"""Write synchronized video + audio; mux with ffmpeg when available."""

from __future__ import annotations

import shutil
import subprocess
import tempfile
import wave
from pathlib import Path
from typing import List

import cv2
import numpy as np

from dpr.audio_buffer_manager import AudioBufferManager
from dpr.buffer_manager import VideoBufferManager


def _write_mp4(frames: List[np.ndarray], fps: float, path: str) -> bool:
    if not frames:
        return False
    h, w = frames[0].shape[:2]
    four = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(path, four, float(fps), (w, h))
    if not writer.isOpened():
        return False
    try:
        for f in frames:
            if f.shape[0] != h or f.shape[1] != w:
                f = cv2.resize(f, (w, h))
            writer.write(f)
        return True
    finally:
        writer.release()


def save_video_audio_mp4(
    video: VideoBufferManager,
    audio: AudioBufferManager,
    out_mp4: str,
) -> tuple[bool, str]:
    """
    Export oldest→newest, trimmed to ``min(len(video), len(audio))`` when both present.

    If ffmpeg is on PATH, muxes H.264 + AAC into ``out_mp4``. Otherwise writes ``out_mp4``
    (video only via OpenCV) and a sidecar ``.wav`` next to it with aligned audio.
    """
    frames = video.snapshot_ordered_oldest_to_newest()
    if not frames:
        return False, "No video frames to save."

    n_vid = len(frames)
    n_aud = len(audio)
    if n_aud == 0:
        ok = video.save_to_mp4(out_mp4)
        if ok:
            return True, "Saved video only (no audio captured)."
        return False, "Failed to write video."

    n = min(n_vid, n_aud)
    frames = frames[:n]
    chunks = audio.snapshot_ordered_oldest_to_newest()[:n]
    pcm = b"".join(chunks)

    ffmpeg = shutil.which("ffmpeg")
    tmpdir = tempfile.mkdtemp(prefix="dpr_export_")
    try:
        vid_tmp = str(Path(tmpdir) / "video.mp4")
        wav_tmp = str(Path(tmpdir) / "audio.wav")

        if not _write_mp4(frames, video.fps, vid_tmp):
            return False, "Could not write temporary video."

        with wave.open(wav_tmp, "wb") as wf:
            wf.setnchannels(audio.channels)
            wf.setsampwidth(2)
            wf.setframerate(audio.sample_rate)
            wf.writeframes(pcm)

        if ffmpeg:
            cmd = [
                ffmpeg,
                "-y",
                "-loglevel",
                "error",
                "-i",
                vid_tmp,
                "-i",
                wav_tmp,
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-shortest",
                out_mp4,
            ]
            r = subprocess.run(cmd, capture_output=True, text=True)
            if r.returncode != 0:
                err = (r.stderr or r.stdout or "ffmpeg failed").strip()
                return False, err
            return True, "Saved video and audio."

        if not _write_mp4(frames, video.fps, out_mp4):
            return False, "Failed to write video file."

        wav_out = str(Path(out_mp4).with_suffix(".wav"))
        with wave.open(wav_out, "wb") as wf:
            wf.setnchannels(audio.channels)
            wf.setsampwidth(2)
            wf.setframerate(audio.sample_rate)
            wf.writeframes(pcm)

        return (
            True,
            f"No ffmpeg on PATH; saved {Path(out_mp4).name} and {Path(wav_out).name}.",
        )
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)
