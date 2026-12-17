"""Unit tests for VideoBufferManager (no GUI)."""

import numpy as np

from dpr.buffer_manager import VideoBufferManager


def test_append_and_length():
    buf = VideoBufferManager(max_frames=450, fps=30.0)
    f = np.zeros((10, 10, 3), dtype=np.uint8)
    buf.append(f)
    assert len(buf) == 1


def test_maxlen_drops_oldest():
    buf = VideoBufferManager(max_frames=3, fps=30.0)
    for i in range(5):
        f = np.full((4, 4, 3), i, dtype=np.uint8)
        buf.append(f)
    assert len(buf) == 3
    ordered = buf.snapshot_ordered_oldest_to_newest()
    assert ordered[0][0, 0, 0] == 2
    assert ordered[-1][0, 0, 0] == 4


def test_delay_index_newest_at_zero_delay():
    buf = VideoBufferManager(max_frames=450, fps=30.0)
    for i in range(10):
        f = np.full((2, 2, 3), i, dtype=np.uint8)
        buf.append(f)
    newest = buf.get_frame_by_delay_seconds(0.0)
    assert newest is not None
    assert newest[0, 0, 0] == 9


def test_delay_seconds_maps_to_frame_offset():
    buf = VideoBufferManager(max_frames=450, fps=30.0)
    for i in range(100):
        f = np.full((2, 2, 3), i, dtype=np.uint8)
        buf.append(f)
    # One frame ago at 30 fps => 1/30 s
    one_frame_back = buf.get_frame_by_delay_seconds(1.0 / 30.0)
    assert one_frame_back is not None
    assert int(one_frame_back[0, 0, 0]) == 98

    # 2 seconds at 30 fps => 60 frames back from newest (index 99)
    two_sec = buf.get_frame_by_delay_seconds(2.0)
    assert two_sec is not None
    assert int(two_sec[0, 0, 0]) == 39


def test_delay_clamps_to_oldest_when_insufficient_history():
    buf = VideoBufferManager(max_frames=450, fps=30.0)
    for i in range(5):
        f = np.full((2, 2, 3), i, dtype=np.uint8)
        buf.append(f)
    far = buf.get_frame_by_delay_seconds(999.0)
    assert far is not None
    assert int(far[0, 0, 0]) == 0


def test_get_frame_at_index_scrubber():
    buf = VideoBufferManager(max_frames=450, fps=30.0)
    for i in range(7):
        buf.append(np.full((2, 2, 3), i, dtype=np.uint8))
    assert buf.get_frame_at_index(0)[0, 0, 0] == 0
    assert buf.get_frame_at_index(6)[0, 0, 0] == 6
    assert buf.get_frame_at_index(-1) is None
    assert buf.get_frame_at_index(99) is None


def test_empty_buffer_returns_none():
    buf = VideoBufferManager()
    assert buf.get_frame_by_delay_seconds(0.0) is None
    assert buf.get_frame_at_index(0) is None


def test_reused_capture_array_cannot_rewrite_replay_history():
    buf = VideoBufferManager(max_frames=3, fps=30.0)
    capture = np.zeros((2, 2, 3), dtype=np.uint8)
    buf.append(capture)
    capture.fill(12)
    buf.append(capture)
    capture.fill(99)

    frames = buf.snapshot_ordered_oldest_to_newest()
    assert [int(frame[0, 0, 0]) for frame in frames] == [0, 12]
    assert all(frame.flags.c_contiguous for frame in frames)
