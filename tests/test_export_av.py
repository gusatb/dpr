"""Export path tests with heavy deps mocked."""

from unittest.mock import MagicMock, patch

import numpy as np

from dpr.audio_buffer_manager import AudioBufferManager
from dpr.buffer_manager import VideoBufferManager
from dpr.export_av import save_video_audio_mp4


def test_save_mux_calls_ffmpeg_when_available():
    vid = VideoBufferManager(max_frames=16, fps=30.0)
    aud = AudioBufferManager(max_chunks=16, sample_rate=48_000, channels=1, fps=30.0)
    f = np.zeros((8, 8, 3), dtype=np.uint8)
    chunk = b"\x00\x00" * aud.samples_per_chunk * aud.channels
    for _ in range(4):
        vid.append(f)
        aud.append_pcm16(chunk)

    fake_run = MagicMock()
    result = MagicMock()
    result.returncode = 0
    result.stderr = ""
    result.stdout = ""
    fake_run.return_value = result
    with patch("dpr.export_av.shutil.which", return_value="/bin/ffmpeg"), patch(
        "dpr.export_av.subprocess.run", fake_run
    ), patch("dpr.export_av._write_mp4", return_value=True):
        ok, msg = save_video_audio_mp4(vid, aud, "/tmp/out.mp4")

    assert ok is True
    assert "audio" in msg.lower()
    fake_run.assert_called_once()
    cmd = fake_run.call_args[0][0]
    assert "/bin/ffmpeg" in cmd
