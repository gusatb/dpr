/** MediaRecorder timeslice — small chunks for responsive GC and MSE-style stitching. */
export const CHUNK_TIMESLICE_MS = 500

export const CHUNK_TIMESLICE_SEC = CHUNK_TIMESLICE_MS / 1000

/**
 * Live delayed cells read one concatenated `blob:` URL. Rebuilding that URL every timeslice
 * (≈0.5s) resets the `<video>` and causes a non-stop decode loop. Rebuild on this interval
 * (longer than a chunk) for stable playback; ref always holds the latest chunk list in between.
 */
export const LIVE_MERGED_REBUILD_MS = 2_000
