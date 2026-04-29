import pytest
from PyQt6.QtWidgets import QApplication


@pytest.fixture(scope="session")
def qapp():
    """Single QApplication for all widget tests."""
    inst = QApplication.instance()
    if inst is None:
        inst = QApplication([])
    return inst
