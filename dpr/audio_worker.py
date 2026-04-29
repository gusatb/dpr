"""Microphone capture on a dedicated thread (PortAudio via sounddevice)."""

from __future__ import annotations

from threading import Lock
from typing import Optional

import numpy as np
from PyQt6.QtCore import QThread

from dpr.audio_buffer_manager import AudioBufferManager


class AudioWorker(QThread):
    """Captures int16 PCM in frame-sized blocks; mirrors VideoWorker pause semantics."""

    def __init__(
        self,
        audio_buffer: AudioBufferManager,
        device: Optional[int] = None,
        parent=None,
    ) -> None:
        super().__init__(parent)
        self._buffer = audio_buffer
        self._device = device
        self._running = False
        self._pause_append = False
        self._pause_lock = Lock()
        self._stream = None

    def set_capture_paused(self, paused: bool) -> None:
        with self._pause_lock:
            self._pause_append = bool(paused)

    def is_capture_paused(self) -> bool:
        with self._pause_lock:
            return self._pause_append

    def stop(self) -> None:
        self._running = False
        if self.isRunning():
            self.wait(8000)

    def run(self) -> None:
        self._running = True

        # ``import sounddevice`` itself raises OSError when the PortAudio native library
        # is missing (common on minimal Linux installs). That happened *outside* our old
        # try/except and aborted the whole process — catch it here and run without mic.
        try:
            import sounddevice as sd
        except (ImportError, OSError):
            while self._running:
                self.msleep(200)
            return

        block = self._buffer.samples_per_chunk
        ch = self._buffer.channels
        dtype = "int16"

        def callback(indata, frames, _time, status) -> None:  # noqa: ARG001
            if not self._running:
                return
            with self._pause_lock:
                if self._pause_append:
                    return
            if indata.shape[0] != block:
                return
            pcm = np.ascontiguousarray(indata, dtype=np.int16)
            self._buffer.append_pcm16(pcm.tobytes())

        try:
            self._stream = sd.InputStream(
                samplerate=self._buffer.sample_rate,
                channels=ch,
                dtype=dtype,
                blocksize=block,
                device=self._device,
                callback=callback,
            )
            self._stream.start()
            while self._running:
                self.msleep(40)
        except Exception:
            # No mic / driver / headless: keep running without audio rather than crash the app.
            while self._running:
                self.msleep(200)
        finally:
            if self._stream is not None:
                try:
                    self._stream.stop()
                    self._stream.close()
                except Exception:
                    pass
                self._stream = None
