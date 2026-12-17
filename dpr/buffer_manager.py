"""
VideoBufferManager — ring buffer of recent frames (GUI-independent).

Indexing math (delay-based "live" views):
- The deque stores frames in chronological order: index 0 is the oldest frame
  still retained, index (n - 1) is the newest.
- delay_seconds maps to a non-negative integer delay in frames:
      delay_frames = int(delay_seconds * fps)
- The frame that was captured `delay_frames` ago relative to "now" (newest)
  lives at:
      target_index = (n - 1) - delay_frames
  clamped to [0, n - 1] so we never read before the oldest stored frame.
- delay_seconds == 0  =>  delay_frames == 0  =>  index (n - 1)  =>  newest.

Replay scrubber:
- Uses direct indices into the same deque (0 .. n-1) for deterministic review.
"""

from __future__ import annotations

from collections import deque
from threading import Lock
from typing import Deque, List, Optional

import cv2
import numpy as np


class VideoBufferManager:
    """
    Thread-safe FIFO ring buffer of video frames (BGR uint8 images).

    Default ``max_frames=450`` holds ~15 s of history at 30 FPS (450 / 30).
    """

    def __init__(self, max_frames: int = 450, fps: float = 30.0) -> None:
        # maxlen enforces drop of oldest frames automatically.
        self._frames: Deque[np.ndarray] = deque(maxlen=max_frames)
        self._lock = Lock()
        self._fps = float(fps)

    @property
    def fps(self) -> float:
        return self._fps

    def set_fps(self, fps: float) -> None:
        """Update assumed FPS for delay_seconds → delay_frames conversion."""
        with self._lock:
            self._fps = float(fps)

    def append(self, frame: np.ndarray) -> None:
        """Append a new frame (copy stored so caller may reuse buffers)."""
        # ascontiguousarray aliases already contiguous capture buffers.
        owned_frame = frame.copy(order="C")
        with self._lock:
            self._frames.append(owned_frame)

    def __len__(self) -> int:
        with self._lock:
            return len(self._frames)

    def clear(self) -> None:
        """Explicit clear (not used by normal UI flows; tests / reset)."""
        with self._lock:
            self._frames.clear()

    def get_frame_by_delay_seconds(self, delay_seconds: float) -> Optional[np.ndarray]:
        """
        Newest frame is at delay 0; larger delay walks backward in time.
        Returns None if buffer is empty.
        """
        delay_frames = int(delay_seconds * self._fps)
        with self._lock:
            n = len(self._frames)
            if n == 0:
                return None
            newest_index = n - 1
            target_index = newest_index - delay_frames
            if target_index < 0:
                target_index = 0
            return self._frames[target_index]

    def get_frame_at_index(self, index: int) -> Optional[np.ndarray]:
        """Direct deque indexing for replay scrubber (0 = oldest in buffer)."""
        with self._lock:
            n = len(self._frames)
            if n == 0 or index < 0 or index >= n:
                return None
            return self._frames[index]

    def snapshot_ordered_oldest_to_newest(self) -> List[np.ndarray]:
        """Thread-safe ordered copy for saving or external analysis."""
        with self._lock:
            return [np.ascontiguousarray(f) for f in self._frames]

    def save_to_mp4(self, path: str, fourcc: str = "mp4v") -> bool:
        """
        Write current buffer oldest→newest using cv2.VideoWriter.
        Returns False if buffer empty or writer could not open.
        """
        frames = self.snapshot_ordered_oldest_to_newest()
        if not frames:
            return False
        h, w = frames[0].shape[:2]
        four = cv2.VideoWriter_fourcc(*fourcc)
        writer = cv2.VideoWriter(path, four, self._fps, (w, h))
        if not writer.isOpened():
            return False
        try:
            for f in frames:
                if f.shape[0] != h or f.shape[1] != w:
                    f = cv2.resize(f, (w, h))
                writer.write(f)
            return True
        finally:
            writer.release()
