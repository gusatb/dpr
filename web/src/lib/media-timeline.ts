function waitForEvent(
  v: HTMLVideoElement,
  events: readonly string[],
  done: () => boolean,
  timeoutMs: number,
): Promise<boolean> {
  return new Promise((resolve) => {
    const finish = (ok: boolean) => {
      clearTimeout(timer)
      for (const ev of events) v.removeEventListener(ev, onEvent)
      resolve(ok)
    }
    const onEvent = () => {
      if (done()) finish(true)
    }
    const timer = window.setTimeout(() => finish(done()), timeoutMs)
    for (const ev of events) v.addEventListener(ev, onEvent)
  })
}

export function waitForSeek(v: HTMLVideoElement, timeoutMs = 4000): Promise<boolean> {
  return waitForEvent(v, ['seeked'], () => !v.seeking, timeoutMs)
}

/**
 * MediaRecorder WebM has no Duration and, after the rolling trim, does not start at t=0. Seeking far past
 * the end makes the browser scan the file and publish the real duration; the earliest buffered time after
 * seeking back is the first frame. Returns media-time bounds, or null if the browser never reports them.
 */
export async function probeMediaTimeline(
  v: HTMLVideoElement,
  timeoutMs = 8000,
): Promise<{ start: number; end: number } | null> {
  let end = v.duration
  if (!Number.isFinite(end)) {
    v.currentTime = 1e101
    await waitForEvent(v, ['durationchange', 'seeked'], () => Number.isFinite(v.duration), timeoutMs)
    end = v.duration
  }
  if (!Number.isFinite(end) || end <= 0) return null
  v.currentTime = 0
  await waitForSeek(v, timeoutMs)
  const start = v.buffered.length ? v.buffered.start(0) : v.seekable.length ? v.seekable.start(0) : 0
  const s = Number.isFinite(start) ? Math.max(0, Math.min(start, end)) : 0
  if (v.currentTime < s) v.currentTime = s
  return { start: s, end }
}