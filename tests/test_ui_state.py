"""Widget-level behavior: layout toggles and replay capture pause."""

from dpr.buffer_manager import VideoBufferManager
from dpr.main_window import MainWindow
from dpr.video_worker import VideoWorker


def test_switching_to_replay_pauses_worker(qapp):
    buf = VideoBufferManager()
    worker = VideoWorker(buf)
    win = MainWindow(buffer_manager=buf, video_worker=worker, auto_start_worker=False)
    try:
        assert not worker.is_capture_paused()
        assert not win.audio_worker.is_capture_paused()
        win._set_mode(MainWindow.MODE_REPLAY)
        assert worker.is_capture_paused()
        assert win.audio_worker.is_capture_paused()
        win._set_mode(MainWindow.MODE_LIVE)
        assert not worker.is_capture_paused()
        assert not win.audio_worker.is_capture_paused()
    finally:
        win.shutdown()


def test_layout_toggle_1x2_vs_2x2(qapp):
    buf = VideoBufferManager()
    worker = VideoWorker(buf)
    win = MainWindow(buffer_manager=buf, video_worker=worker, auto_start_worker=False)
    try:
        assert win._is_two_by_two is False
        win._on_layout_group_id(1)
        assert win._is_two_by_two is True
        assert win._btn_2x2.isChecked()
        win._on_layout_group_id(0)
        assert win._is_two_by_two is False
        assert win._btn_1x2.isChecked()
    finally:
        win.shutdown()


def test_buffer_instance_persists_across_mode_switch(qapp):
    buf = VideoBufferManager()
    worker = VideoWorker(buf)
    win = MainWindow(buffer_manager=buf, video_worker=worker, auto_start_worker=False)
    try:
        same = win.buffer_manager
        win._set_mode(MainWindow.MODE_REPLAY)
        assert win.buffer_manager is same
        win._set_mode(MainWindow.MODE_LIVE)
        assert win.buffer_manager is same
    finally:
        win.shutdown()


def test_replay_nav_shows_replay_stack_page(qapp):
    buf = VideoBufferManager()
    worker = VideoWorker(buf)
    win = MainWindow(buffer_manager=buf, video_worker=worker, auto_start_worker=False)
    try:
        assert win._mode_stack.currentIndex() == MainWindow.MODE_LIVE
        win._on_mode_nav_id(MainWindow.MODE_REPLAY)
        assert win._mode_stack.currentIndex() == MainWindow.MODE_REPLAY
        assert worker.is_capture_paused()
    finally:
        win.shutdown()
