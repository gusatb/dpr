/** Nearest captured frame for `timeSec` (extrapolates at edges). */
export function pickFilmstripFrame(
  timeSec: number,
  durationSec: number,
  frames: readonly string[],
): string | null {
  if (!frames.length) return null
  if (frames.length === 1) return frames[0]!
  if (!Number.isFinite(durationSec) || durationSec <= 0) return frames[0]!
  const ratio = timeSec / durationSec
  const idx = Math.round(ratio * (frames.length - 1))
  return frames[Math.min(frames.length - 1, Math.max(0, idx))]!
}

export type FilmstripTile = {
  src: string
  leftPct: number
  widthPct: number
}

/** Tile the visible window so the bar is always covered (nearest-frame interpolate/extrapolate). */
export function filmstripTilesForView(
  viewStart: number,
  viewEnd: number,
  durationSec: number,
  frames: readonly string[],
  tileCount?: number,
): FilmstripTile[] {
  const span = viewEnd - viewStart
  if (span <= 0 || !frames.length) return []

  const n =
    tileCount ??
    Math.max(10, Math.min(28, Math.ceil(14 * (span / Math.max(durationSec, 0.5)))))

  const tiles: FilmstripTile[] = []
  for (let i = 0; i < n; i += 1) {
    const segStart = viewStart + (i / n) * span
    const segEnd = viewStart + ((i + 1) / n) * span
    const center = (segStart + segEnd) / 2
    const src = pickFilmstripFrame(center, durationSec, frames)
    if (!src) continue
    tiles.push({
      src,
      leftPct: ((segStart - viewStart) / span) * 100,
      widthPct: ((segEnd - segStart) / span) * 100,
    })
  }
  return tiles
}