"""QLabel-based video surface with fixed 16:9 geometry hints."""

from __future__ import annotations

from PyQt6.QtCore import Qt, QSize
from PyQt6.QtGui import QPainter, QPixmap
from PyQt6.QtWidgets import QLabel, QSizePolicy


class VideoDisplayLabel(QLabel):
    """
    Displays a QPixmap centered with letterboxing inside a 16:9 box.
    Uses height-for-width so layouts can reserve correct vertical space.
    """

    def __init__(self, parent=None) -> None:
        super().__init__(parent)
        self._aspect = 16.0 / 9.0
        self.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.setScaledContents(False)
        self.setMinimumSize(320, int(320 / self._aspect))
        self.setSizePolicy(
            QSizePolicy.Policy.Expanding,
            QSizePolicy.Policy.Expanding,
        )
        self.setStyleSheet("background-color: #0d0d0d; border: 1px solid #2a2a2a;")

    def hasHeightForWidth(self) -> bool:  # noqa: N802 (Qt naming)
        return True

    def heightForWidth(self, width: int) -> int:  # noqa: N802
        return max(1, int(width / self._aspect))

    def sizeHint(self) -> QSize:  # noqa: N802
        w = 640
        return QSize(w, int(w / self._aspect))

    def set_frame_pixmap(self, pm: QPixmap) -> None:
        """Scale pixmap to widget size with letterboxing (no geometric distortion)."""
        if pm.isNull():
            self.clear()
            return
        tw, th = max(1, self.width()), max(1, self.height())
        scaled = pm.scaled(
            tw,
            th,
            Qt.AspectRatioMode.KeepAspectRatio,
            Qt.TransformationMode.SmoothTransformation,
        )
        canvas = QPixmap(tw, th)
        canvas.fill(Qt.GlobalColor.black)
        x = (tw - scaled.width()) // 2
        y = (th - scaled.height()) // 2
        painter = QPainter(canvas)
        painter.drawPixmap(x, y, scaled)
        painter.end()
        super().setPixmap(canvas)
