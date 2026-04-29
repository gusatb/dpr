"""BGR (OpenCV) → QPixmap conversion for the GUI thread."""

from __future__ import annotations

import cv2
import numpy as np
from PyQt6.QtGui import QImage, QPixmap


def bgr_frame_to_qpixmap(frame: np.ndarray) -> QPixmap:
    """Convert a contiguous BGR uint8 image to QPixmap (RGB888 copy)."""
    if frame is None or frame.size == 0:
        return QPixmap()
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    h, w, ch = rgb.shape
    bytes_per_line = ch * w
    qimg = QImage(
        rgb.data,
        w,
        h,
        bytes_per_line,
        QImage.Format.Format_RGB888,
    ).copy()
    return QPixmap.fromImage(qimg)
