"""AudioBufferManager unit tests (no hardware)."""

from dpr.audio_buffer_manager import AudioBufferManager


def test_append_and_expected_chunk_size():
    buf = AudioBufferManager(max_chunks=450, sample_rate=48_000, channels=1, fps=30.0)
    assert buf.samples_per_chunk == 1600
    assert buf.expected_bytes_per_chunk() == 3200
    buf.append_pcm16(b"\x00\x01" * 1600)
    assert len(buf) == 1


def test_maxlen_and_snapshot():
    buf = AudioBufferManager(max_chunks=3, sample_rate=30_000, channels=1, fps=10.0)
    chunk = b"\x02" * buf.expected_bytes_per_chunk()
    for _ in range(5):
        buf.append_pcm16(chunk)
    assert len(buf) == 3
    snap = buf.snapshot_ordered_oldest_to_newest()
    assert len(snap) == 3
