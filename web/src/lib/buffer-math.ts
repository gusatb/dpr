import { CHUNK_TIMESLICE_SEC } from '@/hooks/chunk-constants'

/** UI delay uses 0.5s steps; at/above this value the cell uses MSE timing (below = media direct when visible). */
export const UI_DVR_BASELINE_SEC = 0.5

/** Extra MSE seek behind live edge: UI 0.5s → 0, UI 1s → 0.5s, … */
export function dvrOffsetFromUiDelay(uiDelaySec: number) {
  if (!Number.isFinite(uiDelaySec)) return 0
  return Math.max(0, uiDelaySec - UI_DVR_BASELINE_SEC)
}

/**
 * Map wall-clock time within the buffer (0 = start of window, t = end) to blob index range
 * for export or stitching. Chunks are assumed to be `timeslice` seconds apart (e.g. 0.5s) — this
 * matches the MediaRecorder timeslice contract used in useVideoBuffer.
 */
export function timeRangeToChunkIndexRange(
  startSec: number,
  endSec: number,
  timesliceSec: number = CHUNK_TIMESLICE_SEC,
  totalChunks: number,
): { start: number; end: number } {
  if (totalChunks <= 0) return { start: 0, end: -1 }
  if (endSec < startSec) return { start: 0, end: -1 }

  const t = Math.max(timesliceSec, 1e-6)
  let start = Math.floor(startSec / t)
  let end = Math.ceil(endSec / t) - 1
  if (end < start) end = start
  start = Math.max(0, start)
  end = Math.min(totalChunks - 1, end)
  return { start, end }
}

/** Approximate end offset (seconds) of buffer given chunk count and timeslice. */
export function approxBufferDurationSec(chunkCount: number, timesliceSec: number = CHUNK_TIMESLICE_SEC) {
  return Math.max(0, chunkCount * timesliceSec)
}

/** For a delay D (seconds) from "live" edge, compute seek time into a concatenated blob whose duration is `blobDurationSec`. */
export function seekTimeForDelay(delaySec: number, blobDurationSec: number) {
  if (!Number.isFinite(blobDurationSec) || blobDurationSec <= 0) return 0
  if (!Number.isFinite(delaySec)) return 0
  const t = Math.max(0, Math.min(blobDurationSec - 1e-3, blobDurationSec - delaySec))
  return Number.isFinite(t) ? t : 0
}

/**
 * MSE “DVR” seek: at media time `liveEdgeSec` (end of the MediaSource buffer), the picture that is
 * `delaySec` wall-clock seconds behind the live edge is at `liveEdge - delay` (clamped to
 * the currently buffered [bufferStart, liveEdge]).
 */
export function mseSeekTimeFromDelay(
  liveEdgeSec: number,
  delaySec: number,
  bufferStartSec: number,
) {
  if (!Number.isFinite(liveEdgeSec) || liveEdgeSec <= 0) return 0
  const d = Math.max(0, delaySec)
  const available = Math.max(0, liveEdgeSec - bufferStartSec)
  if (d > available + 1e-6) {
    return bufferStartSec
  }
  const t = liveEdgeSec - d
  return Math.max(bufferStartSec, Math.min(t, liveEdgeSec - 1e-4))
}

/** Given absolute seconds [rangeStart, rangeEnd] in buffer timeline, convert to start offset + duration for ffmpeg. */
export function rangeToFfmpegTrim(startSec: number, endSec: number) {
  const d = Math.max(0, endSec - startSec)
  return { fromSec: startSec, durationSec: d }
}
