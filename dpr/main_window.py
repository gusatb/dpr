"""
Main PyQt6 window: stacked modes, layout toggles, and timer-driven refresh.

The VideoBufferManager instance is owned here and passed to VideoWorker; it is
never recreated when switching modes or internal layouts.
"""

from __future__ import annotations

from typing import List, Optional

from PyQt6.QtCore import Qt, QTimer
from PyQt6.QtWidgets import (
    QButtonGroup,
    QDoubleSpinBox,
    QFileDialog,
    QGridLayout,
    QHBoxLayout,
    QLabel,
    QMessageBox,
    QPushButton,
    QSizePolicy,
    QSlider,
    QStackedWidget,
    QVBoxLayout,
    QWidget,
)

from dpr.audio_buffer_manager import AudioBufferManager
from dpr.audio_worker import AudioWorker
from dpr.buffer_manager import VideoBufferManager
from dpr.export_av import save_video_audio_mp4
from dpr.frame_utils import bgr_frame_to_qpixmap
from dpr.replay_audio import ReplayAudioPlayer
from dpr.styles import DARK_THEME
from dpr.video_widget import VideoDisplayLabel
from dpr.video_worker import VideoWorker


def _clear_layout(layout) -> None:
    """Remove all items from a layout without deleting child widgets."""
    while layout.count():
        item = layout.takeAt(0)
        w = item.widget()
        if w is not None:
            w.setParent(None)
        lay = item.layout()
        if lay is not None:
            _clear_layout(lay)


class MainWindow(QWidget):
    """
    Root widget (embeddable in QMainWindow or used as top-level for tests).

    Mode 0: Delay playback — 1×2 or 2×2 grids with independent delay spinboxes (video only).
    Mode 1: Replay — frozen buffer, scrubber, play/pause with audio, export to MP4 (+ audio).
    """

    MODE_LIVE = 0
    MODE_REPLAY = 1

    def __init__(
        self,
        buffer_manager: Optional[VideoBufferManager] = None,
        video_worker: Optional[VideoWorker] = None,
        audio_worker: Optional[AudioWorker] = None,
        camera_index: int = 0,
        auto_start_worker: bool = True,
        parent=None,
    ) -> None:
        super().__init__(parent)
        self.setWindowTitle("DPR — Delayed Playback Recording")
        self.setStyleSheet(DARK_THEME)

        self._buffer = buffer_manager or VideoBufferManager(max_frames=450, fps=30.0)
        self._worker = video_worker or VideoWorker(self._buffer, camera_index=camera_index)
        self._audio_buf = AudioBufferManager(
            max_chunks=450,
            sample_rate=48_000,
            channels=1,
            fps=self._buffer.fps,
        )
        self._audio_worker = audio_worker or AudioWorker(self._audio_buf)
        self._replay_audio = ReplayAudioPlayer(self._audio_buf, parent=self)

        self._live_labels: List[VideoDisplayLabel] = []
        self._delay_boxes: List[QDoubleSpinBox] = []
        for _ in range(4):
            self._live_labels.append(VideoDisplayLabel())
            sp = QDoubleSpinBox()
            sp.setRange(0.0, 15.0)
            sp.setSingleStep(0.1)
            sp.setDecimals(1)
            sp.setSuffix(" s delay")
            sp.setKeyboardTracking(False)
            self._delay_boxes.append(sp)

        self._live_host = QWidget()
        self._live_outer_layout = QVBoxLayout(self._live_host)
        self._live_inner = QWidget()
        self._live_outer_layout.addWidget(self._live_inner, stretch=1)

        self._shutdown_done = False
        self._build_ui()

        self._refresh_timer = QTimer(self)
        self._refresh_timer.setInterval(33)
        self._refresh_timer.timeout.connect(self._on_refresh_tick)

        self._replay_timer = QTimer(self)
        self._replay_timer.setInterval(33)
        self._replay_timer.timeout.connect(self._on_replay_tick)

        self._mode_stack.currentChanged.connect(self._on_mode_changed)
        self._mode_nav_group.idClicked.connect(self._on_mode_nav_id)
        self._layout_group.idClicked.connect(self._on_layout_group_id)

        self._scrub_slider.valueChanged.connect(self._on_scrub_changed)

        self._is_two_by_two = False
        self._rebuild_live_inner_layout()

        if auto_start_worker:
            self._worker.start()
            self._audio_worker.start()
        self._refresh_timer.start()
        self._apply_mode(self.MODE_LIVE)
        self._worker.set_capture_paused(False)
        self._audio_worker.set_capture_paused(False)

    @property
    def buffer_manager(self) -> VideoBufferManager:
        return self._buffer

    @property
    def video_worker(self) -> VideoWorker:
        return self._worker

    @property
    def audio_buffer(self) -> AudioBufferManager:
        return self._audio_buf

    @property
    def audio_worker(self) -> AudioWorker:
        return self._audio_worker

    def _build_ui(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(12, 12, 12, 12)
        root.setSpacing(10)

        nav = QHBoxLayout()
        self._btn_live = QPushButton("Delay Playback")
        self._btn_live.setCheckable(True)
        self._btn_replay = QPushButton("Replay")
        self._btn_replay.setCheckable(True)
        self._mode_nav_group = QButtonGroup(self)
        self._mode_nav_group.setExclusive(True)
        self._mode_nav_group.addButton(self._btn_live, self.MODE_LIVE)
        self._mode_nav_group.addButton(self._btn_replay, self.MODE_REPLAY)
        self._btn_live.setChecked(True)
        nav.addWidget(self._btn_live)
        nav.addWidget(self._btn_replay)
        nav.addStretch(1)
        self._close_btn = QPushButton("Close")
        self._close_btn.clicked.connect(self._on_close_clicked)
        nav.addWidget(self._close_btn)
        title = QLabel("DPR")
        title.setObjectName("navTitle")
        nav.addWidget(title)
        root.addLayout(nav)

        self._mode_stack = QStackedWidget()
        self._mode_stack.setSizePolicy(
            QSizePolicy.Policy.Expanding,
            QSizePolicy.Policy.Expanding,
        )
        self._mode_stack.addWidget(self._build_live_page())
        self._mode_stack.addWidget(self._build_replay_page())
        root.addWidget(self._mode_stack, stretch=1)

    def _build_live_page(self) -> QWidget:
        page = QWidget()
        layout = QVBoxLayout(page)
        layout.setSpacing(8)

        toggle_row = QHBoxLayout()
        self._btn_1x2 = QPushButton("1×2 Side-by-Side")
        self._btn_2x2 = QPushButton("2×2 Grid")
        for b in (self._btn_1x2, self._btn_2x2):
            b.setCheckable(True)
        self._btn_1x2.setChecked(True)
        self._layout_group = QButtonGroup(self)
        self._layout_group.setExclusive(True)
        self._layout_group.addButton(self._btn_1x2, 0)
        self._layout_group.addButton(self._btn_2x2, 1)
        toggle_row.addWidget(self._btn_1x2)
        toggle_row.addWidget(self._btn_2x2)
        toggle_row.addStretch(1)
        layout.addLayout(toggle_row)

        layout.addWidget(self._live_host, stretch=1)
        return page

    def _on_layout_group_id(self, layout_id: int) -> None:
        self._is_two_by_two = bool(layout_id)
        self._btn_1x2.setChecked(layout_id == 0)
        self._btn_2x2.setChecked(layout_id == 1)
        self._rebuild_live_inner_layout()

    def _rebuild_live_inner_layout(self) -> None:
        """Reuse the same four QLabel / spinbox instances; only the layout changes."""
        inner = self._live_inner
        old = inner.layout()
        if old is not None:
            _clear_layout(old)
            old.deleteLater()

        if not self._is_two_by_two:
            lay = QHBoxLayout(inner)
            lay.setSpacing(10)
            for i in range(2):
                col = QVBoxLayout()
                col.addWidget(self._live_labels[i], stretch=1)
                col.addWidget(self._delay_boxes[i])
                lay.addLayout(col, stretch=1)
            for i in range(2, 4):
                self._live_labels[i].setParent(inner)
                self._delay_boxes[i].setParent(inner)
                self._live_labels[i].hide()
                self._delay_boxes[i].hide()
        else:
            lay = QGridLayout(inner)
            lay.setSpacing(10)
            coords = [(0, 0), (0, 1), (1, 0), (1, 1)]
            for i, (r, c) in enumerate(coords):
                col = QVBoxLayout()
                col.addWidget(self._live_labels[i], stretch=1)
                col.addWidget(self._delay_boxes[i])
                lay.addLayout(col, r, c)
            for i in range(4):
                self._live_labels[i].show()
                self._delay_boxes[i].show()

    def _build_replay_page(self) -> QWidget:
        page = QWidget()
        outer = QVBoxLayout(page)
        outer.setSpacing(10)

        self._replay_label = VideoDisplayLabel()
        self._replay_label.setSizePolicy(
            QSizePolicy.Policy.Expanding,
            QSizePolicy.Policy.Expanding,
        )
        outer.addWidget(self._replay_label, stretch=1)

        bar = QHBoxLayout()
        self._scrub_slider = QSlider(Qt.Orientation.Horizontal)
        self._scrub_slider.setMinimum(0)
        self._scrub_slider.setMaximum(0)
        self._scrub_slider.setSingleStep(1)
        self._scrub_slider.setPageStep(5)
        bar.addWidget(QLabel("Frame"))
        bar.addWidget(self._scrub_slider, stretch=1)

        self._play_btn = QPushButton("Play")
        self._play_btn.setCheckable(True)
        self._play_btn.toggled.connect(self._on_replay_play_toggled)
        bar.addWidget(self._play_btn)

        self._save_btn = QPushButton("Replay")
        self._save_btn.setToolTip("Save video and audio to an MP4 file…")
        self._save_btn.clicked.connect(self._on_save_clicked)
        bar.addWidget(self._save_btn)
        outer.addLayout(bar)
        return page

    def _on_mode_nav_id(self, mode_id: int) -> None:
        """Exclusive nav buttons drive the primary QStackedWidget index."""
        self._mode_stack.setCurrentIndex(int(mode_id))

    def _set_mode(self, mode: int) -> None:
        self._mode_stack.setCurrentIndex(mode)

    def _apply_mode(self, mode: int) -> None:
        self._mode_stack.setCurrentIndex(mode)
        self._mode_nav_group.blockSignals(True)
        b = self._mode_nav_group.button(mode)
        if b is not None:
            b.setChecked(True)
        self._mode_nav_group.blockSignals(False)

    def _on_mode_changed(self, index: int) -> None:
        self._mode_nav_group.blockSignals(True)
        b = self._mode_nav_group.button(index)
        if b is not None:
            b.setChecked(True)
        self._mode_nav_group.blockSignals(False)

        live = index == self.MODE_LIVE
        self._worker.set_capture_paused(not live)
        self._audio_worker.set_capture_paused(not live)
        if live:
            self._replay_audio.stop()
            self._replay_timer.stop()
            self._play_btn.setChecked(False)
            self._play_btn.setText("Play")
        else:
            self._sync_replay_scrub_bounds()
            self._update_replay_frame()

    def _sync_replay_scrub_bounds(self) -> None:
        n_vid = len(self._buffer)
        n_aud = len(self._audio_buf)
        if n_vid == 0:
            n = 0
        elif n_aud == 0:
            n = n_vid
        else:
            n = min(n_vid, n_aud)
        self._scrub_slider.blockSignals(True)
        self._scrub_slider.setMaximum(max(0, n - 1))
        if n == 0:
            self._scrub_slider.setValue(0)
        else:
            self._scrub_slider.setValue(n - 1)
        self._scrub_slider.blockSignals(False)

    def _on_scrub_changed(self, _value: int) -> None:
        if self._mode_stack.currentIndex() != self.MODE_REPLAY:
            return
        self._update_replay_frame()

    def _on_replay_play_toggled(self, checked: bool) -> None:
        self._play_btn.setText("Pause" if checked else "Play")
        if checked:
            self._replay_timer.start()
        else:
            self._replay_timer.stop()

    def _on_replay_tick(self) -> None:
        if self._mode_stack.currentIndex() != self.MODE_REPLAY:
            return
        v = self._scrub_slider.value()
        if v < self._scrub_slider.maximum():
            self._scrub_slider.setValue(v + 1)
        else:
            self._replay_timer.stop()
            self._play_btn.setChecked(False)

    def _update_replay_frame(self) -> None:
        idx = self._scrub_slider.value()
        frame = self._buffer.get_frame_at_index(idx)
        pm = bgr_frame_to_qpixmap(frame) if frame is not None else None
        if pm is None or pm.isNull():
            self._replay_label.clear()
        else:
            self._replay_label.set_frame_pixmap(pm)
        if self._mode_stack.currentIndex() == self.MODE_REPLAY:
            self._replay_audio.play_index(idx)

    def _on_close_clicked(self) -> None:
        self.window().close()

    def shutdown(self) -> None:
        """Stop timers and the capture thread (safe to call more than once)."""
        if self._shutdown_done:
            return
        self._shutdown_done = True
        self._refresh_timer.stop()
        self._replay_timer.stop()
        self._replay_audio.shutdown()
        self._audio_worker.stop()
        self._worker.stop()

    def _on_save_clicked(self) -> None:
        path, _ = QFileDialog.getSaveFileName(
            self,
            "Save delayed buffer",
            "",
            "MP4 Video (*.mp4)",
        )
        if not path:
            return
        if not path.lower().endswith(".mp4"):
            path += ".mp4"
        ok, msg = save_video_audio_mp4(self._buffer, self._audio_buf, path)
        if ok:
            QMessageBox.information(self, "Save", msg)
        else:
            QMessageBox.warning(self, "Save", msg)

    def _on_refresh_tick(self) -> None:
        if self._mode_stack.currentIndex() == self.MODE_REPLAY:
            return
        count = 4 if self._is_two_by_two else 2
        for i in range(count):
            delay_s = self._delay_boxes[i].value()
            frame = self._buffer.get_frame_by_delay_seconds(delay_s)
            pm = bgr_frame_to_qpixmap(frame) if frame is not None else None
            if pm is None or pm.isNull():
                self._live_labels[i].clear()
            else:
                self._live_labels[i].set_frame_pixmap(pm)

    def closeEvent(self, event) -> None:  # noqa: N802
        self.shutdown()
        super().closeEvent(event)
