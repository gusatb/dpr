/** Visible timeline window so the trim range fills ~`fillRatio` of the bar (NLE-style). */
export function zoomedTimelineWindow(
  duration: number,
  rangeStart: number,
  rangeEnd: number,
  fillRatio = 0.72,
): { viewStart: number; viewEnd: number } {
  if (!Number.isFinite(duration) || duration <= 0) {
    return { viewStart: 0, viewEnd: 0 }
  }
  const rs = Math.max(0, Math.min(duration, rangeStart))
  const re = Math.max(rs, Math.min(duration, rangeEnd))
  const sel = Math.max(re - rs, 0.05)

  if (sel >= duration * 0.92) {
    return { viewStart: 0, viewEnd: duration }
  }

  const minSpan = Math.min(duration, Math.max(sel / fillRatio, sel + 0.75))
  let viewStart = (rs + re) / 2 - minSpan / 2
  let viewEnd = viewStart + minSpan

  if (viewStart < 0) {
    viewEnd -= viewStart
    viewStart = 0
  }
  if (viewEnd > duration) {
    viewStart -= viewEnd - duration
    viewEnd = duration
  }
  viewStart = Math.max(0, viewStart)
  viewEnd = Math.min(duration, Math.max(viewStart + 0.05, viewEnd))

  return { viewStart, viewEnd }
}

export function timeToTimelinePercent(
  time: number,
  viewStart: number,
  viewEnd: number,
): number {
  const span = viewEnd - viewStart
  if (!Number.isFinite(span) || span <= 0) return 0
  return Math.min(100, Math.max(0, ((time - viewStart) / span) * 100))
}

export function timelinePercentToTime(
  percent: number,
  viewStart: number,
  viewEnd: number,
): number {
  const span = viewEnd - viewStart
  if (!Number.isFinite(span) || span <= 0) return viewStart
  const p = Math.min(1, Math.max(0, percent / 100))
  return viewStart + p * span
}

/**
 * Zoom follows `anchor` until release; while dragging trim, expand only if the live range exceeds the anchor view.
 */
export function activeTimelineView(
  duration: number,
  anchorStart: number,
  anchorEnd: number,
  liveStart: number,
  liveEnd: number,
  expandWhileSelecting: boolean,
): { viewStart: number; viewEnd: number } {
  const anchored = zoomedTimelineWindow(duration, anchorStart, anchorEnd)
  if (!expandWhileSelecting) return anchored
  if (liveStart < anchored.viewStart - 1e-6 || liveEnd > anchored.viewEnd + 1e-6) {
    return zoomedTimelineWindow(duration, liveStart, liveEnd)
  }
  return anchored
}