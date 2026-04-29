"""Application entry point."""

from __future__ import annotations

import sys

from PyQt6.QtWidgets import QApplication, QMainWindow

from dpr.main_window import MainWindow
from dpr.styles import DARK_THEME


class DprMainWindow(QMainWindow):
    """Top-level shell so the window close (X) reliably tears down the worker thread."""

    def __init__(self) -> None:
        super().__init__()
        self.setWindowTitle("DPR — Delayed Playback Recording")
        self.setStyleSheet(DARK_THEME)
        self._content = MainWindow(parent=self)
        self.setCentralWidget(self._content)

    def closeEvent(self, event) -> None:  # noqa: N802
        cw = self.centralWidget()
        if isinstance(cw, MainWindow):
            cw.shutdown()
        super().closeEvent(event)


def main() -> None:
    app = QApplication(sys.argv)
    win = DprMainWindow()
    win.resize(1280, 800)
    win.show()
    raise SystemExit(app.exec())
