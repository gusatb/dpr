"""Replay-only PCM playback via Qt Multimedia (no audio in live mode)."""

from __future__ import annotations

from typing import Optional

from PyQt6.QtCore import QObject
from PyQt6.QtMultimedia import QAudioFormat, QAudioSink, QMediaDevices

from dpr.audio_buffer_manager import AudioBufferManager


class ReplayAudioPlayer(QObject):
    """Plays frame-aligned int16 PCM chunks during replay; call :meth:`stop` in live mode."""

    def __init__(self, audio_buffer: AudioBufferManager, parent=None) -> None:
        super().__init__(parent)
        self._buf = audio_buffer
        self._sink: Optional[QAudioSink] = None
        self._disabled = False

    def stop(self) -> None:
        if self._sink is not None:
            try:
                self._sink.stop()
            except Exception:
                pass

    def shutdown(self) -> None:
        self.stop()
        self._sink = None

    def _ensure_sink(self) -> Optional[QAudioSink]:
        if self._disabled:
            return None
        if self._sink is not None:
            return self._sink
        try:
            fmt = QAudioFormat()
            fmt.setSampleRate(self._buf.sample_rate)
            fmt.setChannelCount(self._buf.channels)
            fmt.setSampleFormat(QAudioFormat.SampleFormat.Int16)
            dev = QMediaDevices.defaultAudioOutput()
            if dev is None or dev.isNull():
                self._disabled = True
                return None
            self._sink = QAudioSink(dev, fmt, self)
            self._sink.setVolume(1.0)
            return self._sink
        except Exception:
            self._disabled = True
            return None

    def play_index(self, index: int) -> None:
        """Queue one frame of audio; stops any previous sink output first."""
        chunk = self._buf.get_chunk_at_index(index)
        if not chunk:
            self.stop()
            return
        sink = self._ensure_sink()
        if sink is None:
            return
        try:
            sink.stop()
            io = sink.start()
            if io is None:
                return
            data = bytes(chunk)
            written = 0
            while written < len(data):
                n = io.write(data[written:])
                if n <= 0:
                    break
                written += n
        except Exception:
            self._disabled = True
