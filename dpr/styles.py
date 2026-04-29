"""Application-wide dark theme (Qt stylesheet)."""

DARK_THEME = """
QMainWindow, QWidget {
    background-color: #1e1e1e;
    color: #e6e6e6;
    font-size: 13px;
}
QPushButton {
    background-color: #2d2d2d;
    border: 1px solid #3d3d3d;
    border-radius: 6px;
    padding: 8px 14px;
}
QPushButton:hover { background-color: #3a3a3a; }
QPushButton:checked, QPushButton[active="true"] {
    background-color: #0e639c;
    border-color: #1177bb;
}
QSlider::groove:horizontal {
    height: 6px;
    background: #2d2d2d;
    border-radius: 3px;
}
QSlider::handle:horizontal {
    width: 16px;
    margin: -6px 0;
    background: #cfcfcf;
    border-radius: 8px;
}
QDoubleSpinBox, QSpinBox {
    background-color: #252526;
    border: 1px solid #3d3d3d;
    border-radius: 4px;
    padding: 4px;
}
QLabel#navTitle {
    font-weight: 600;
    font-size: 15px;
    color: #f0f0f0;
}
"""
