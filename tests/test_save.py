"""Tests for MP4 export with mocked cv2.VideoWriter."""

from unittest.mock import MagicMock, patch

import numpy as np
import pytest

from dpr.buffer_manager import VideoBufferManager


def test_save_iterates_frames_in_order():
    buf = VideoBufferManager(max_frames=450, fps=30.0)
    for i in range(4):
        buf.append(np.full((8, 8, 3), i, dtype=np.uint8))

    writer = MagicMock()
    writer.isOpened.return_value = True

    with patch("dpr.buffer_manager.cv2.VideoWriter", return_value=writer) as mock_writer_cls:
        ok = buf.save_to_mp4("/tmp/fake.mp4")
    assert ok is True

    mock_writer_cls.assert_called_once()
    _path, _fourcc, fps, size = mock_writer_cls.call_args[0]
    assert fps == pytest.approx(30.0)
    assert size == (8, 8)

    assert writer.write.call_count == 4
    written = [c.args[0][0, 0, 0] for c in writer.write.call_args_list]
    assert written == [0, 1, 2, 3]
    writer.release.assert_called_once()


def test_save_returns_false_when_empty():
    buf = VideoBufferManager()
    writer = MagicMock()
    writer.isOpened.return_value = True
    with patch("dpr.buffer_manager.cv2.VideoWriter", return_value=writer):
        ok = buf.save_to_mp4("/tmp/empty.mp4")
    assert ok is False
    writer.write.assert_not_called()
