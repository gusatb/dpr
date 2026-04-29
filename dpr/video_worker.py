"""Background capture thread — never blocks the GUI thread."""

from __future__ import annotations

from threading import Lock
from typing import Optional

import cv2
from PyQt6.QtCore import QThread, pyqtSignal

from dpr.buffer_manager import VideoBufferManager


class VideoWorker(QThread):
    """
    Reads frames from a camera in a dedicated thread and appends to VideoBufferManager.

    When capture is paused (Replay & Save mode), frames are not appended; the deque
    is frozen while the user scrubs and optionally exports.
    """

    # Emitted after each successful read while running (BGR ndarray). Optional hook.
    frame_read = pyqtSignal(object)

    def __init__(
        self,
        buffer_manager: VideoBufferManager,
        camera_index: int = 0,
        parent=None,
    ) -> None:
        super().__init__(parent)
        self._buffer = buffer_manager
        self._camera_index = int(camera_index)
        self._running = False
        self._pause_append = False
        self._pause_lock = Lock()
        self._cap_lock = Lock()
        self._cap: Optional[cv2.VideoCapture] = None

    def set_capture_paused(self, paused: bool) -> None:
        """When True, camera may still be polled lightly but buffer is not grown."""
        with self._pause_lock:
            self._pause_append = bool(paused)

    def is_capture_paused(self) -> bool:
        with self._pause_lock:
            return self._pause_append

    def stop(self) -> None:
        """Request shutdown and release the camera (may unblock a stuck ``read()``)."""
        self._running = False
        with self._cap_lock:
            cap = self._cap
            self._cap = None
        if cap is not None:
            try:
                cap.release()
            except Exception:
                pass
        if self.isRunning():
            self.wait(8000)

    def run(self) -> None:
        self._running = True
        cap = cv2.VideoCapture(self._camera_index)
        with self._cap_lock:
            self._cap = cap
        try:
            try:
                cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
            except Exception:
                pass

            while self._running:
                with self._pause_lock:
                    paused = self._pause_append
                if paused:
                    self.msleep(40)
                    continue

                ok, frame = cap.read()
                if not ok or frame is None:
                    self.msleep(5)
                    continue

                self._buffer.append(frame)
                self.frame_read.emit(frame)
        finally:
            with self._cap_lock:
                c = self._cap
                self._cap = None
            if c is not None:
                try:
                    c.release()
                except Exception:
                    pass
