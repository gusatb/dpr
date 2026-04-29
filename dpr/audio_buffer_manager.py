"""
AudioBufferManager — ring buffer of PCM chunks aligned to video frame cadence.

Each chunk is one video-frame duration of audio (sample_rate / fps samples per channel),
stored as little-endian int16 bytes (interleaved if stereo).
"""

from __future__ import annotations

from collections import deque
from threading import Lock
from typing import Deque, List, Optional


class AudioBufferManager:
    def __init__(
        self,
        max_chunks: int = 450,
        sample_rate: int = 48_000,
        channels: int = 1,
        fps: float = 30.0,
    ) -> None:
        self._chunks: Deque[bytes] = deque(maxlen=max_chunks)
        self._lock = Lock()
        self._sample_rate = int(sample_rate)
        self._channels = int(channels)
        self._fps = float(fps)
        self._samples_per_chunk = max(1, int(round(self._sample_rate / self._fps)))

    @property
    def sample_rate(self) -> int:
        return self._sample_rate

    @property
    def channels(self) -> int:
        return self._channels

    @property
    def samples_per_chunk(self) -> int:
        return self._samples_per_chunk

    def expected_bytes_per_chunk(self) -> int:
        return self._samples_per_chunk * self._channels * 2

    def append_pcm16(self, pcm: bytes) -> None:
        """Append one frame-aligned PCM chunk (length should match expected_bytes_per_chunk)."""
        with self._lock:
            self._chunks.append(bytes(pcm))

    def __len__(self) -> int:
        with self._lock:
            return len(self._chunks)

    def get_chunk_at_index(self, index: int) -> Optional[bytes]:
        with self._lock:
            n = len(self._chunks)
            if n == 0 or index < 0 or index >= n:
                return None
            return self._chunks[index]

    def snapshot_ordered_oldest_to_newest(self) -> List[bytes]:
        with self._lock:
            return [bytes(c) for c in self._chunks]

    def concatenated_pcm16(self) -> bytes:
        with self._lock:
            return b"".join(self._chunks)
