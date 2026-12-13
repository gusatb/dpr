import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  activeTimelineView,
  timeToTimelinePercent,
  timelinePercentToTime,
} from '@/lib/replay-timeline-view'
import { useReplayFilmstrip } from '@/hooks/useReplayFilmstrip'
import { filmstripTilesForView } from '@/lib/replay-filmstrip'

type DragKind = 'in' | 'out' | 'playhead' | 'pan' | null

type Props = {
  url: string | null
  /** Media time of the first frame; every other time prop is relative to it. */
  mediaStartSec: number
  duration: number
  rangeStart: number
  rangeEnd: number
  currentTime: number
  onRangeChange: (start: number, end: number) => void
  onRangeCommit: (start: number, end: number) => void
  onSeek: (time: number) => void
}

export function ReplayTimeline({
  url,
  mediaStartSec,
  duration,
  rangeStart,
  rangeEnd,
  currentTime,
  onRangeChange,
  onRangeCommit,
  onSeek,
}: Props) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<DragKind>(null)
  const pendingRange = useRef({ start: rangeStart, end: rangeEnd })
  const [committedAnchor, setZoomAnchor] = useState({ start: rangeStart, end: rangeEnd, duration })
  const zoomAnchor =
    committedAnchor.duration === duration ? committedAnchor : { start: rangeStart, end: rangeEnd }

  useEffect(() => {
    pendingRange.current = { start: rangeStart, end: rangeEnd }
  }, [rangeStart, rangeEnd])

  const selectingTrim = drag === 'in' || drag === 'out'
  const { viewStart, viewEnd } = useMemo(
    () =>
      activeTimelineView(
        duration,
        zoomAnchor.start,
        zoomAnchor.end,
        rangeStart,
        rangeEnd,
        selectingTrim,
      ),
    [duration, rangeEnd, rangeStart, selectingTrim, zoomAnchor.end, zoomAnchor.start],
  )

  const { frames, loading: filmstripLoading } = useReplayFilmstrip(url, duration, mediaStartSec)
  const span = viewEnd - viewStart

  const clientXToTime = useCallback(
    (clientX: number) => {
      const el = trackRef.current
      if (!el || span <= 0) return viewStart
      const rect = el.getBoundingClientRect()
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
      return timelinePercentToTime(ratio * 100, viewStart, viewEnd)
    },
    [span, viewEnd, viewStart],
  )

  const beginDrag = useCallback(
    (e: React.PointerEvent, kind: DragKind) => {
      if (span <= 0) return
      e.preventDefault()
      e.stopPropagation()
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      pendingRange.current = { start: rangeStart, end: rangeEnd }
      setDrag(kind)
    },
    [rangeEnd, rangeStart, span],
  )

  useEffect(() => {
    if (!drag) return

    const applyRange = (start: number, end: number) => {
      pendingRange.current = { start, end }
      onRangeChange(start, end)
    }

    const onMove = (e: PointerEvent) => {
      const t = clientXToTime(e.clientX)
      const { start: rs, end: re } = pendingRange.current
      if (drag === 'playhead' || drag === 'pan') {
        onSeek(Math.min(duration, Math.max(0, t)))
        return
      }
      if (drag === 'in') {
        applyRange(Math.min(re - 0.05, Math.max(0, t)), re)
        return
      }
      if (drag === 'out') {
        applyRange(rs, Math.max(rs + 0.05, Math.min(duration, t)))
      }
    }

    const onUp = () => {
      const kind = drag
      const { start, end } = pendingRange.current
      setDrag(null)
      if (kind === 'in' || kind === 'out') {
        setZoomAnchor({ start, end, duration })
      }
      onRangeCommit(start, end)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [drag, clientXToTime, duration, onRangeChange, onRangeCommit, onSeek])

  const inPct = timeToTimelinePercent(rangeStart, viewStart, viewEnd)
  const outPct = timeToTimelinePercent(rangeEnd, viewStart, viewEnd)
  const playPct = timeToTimelinePercent(currentTime, viewStart, viewEnd)

  const filmstripTiles = useMemo(
    () =>
      frames?.length
        ? filmstripTilesForView(viewStart, viewEnd, duration, frames)
        : [],
    [duration, frames, viewEnd, viewStart],
  )

  return (
    <div className="space-y-2">
      <div
        ref={trackRef}
        className="relative h-16 w-full cursor-pointer overflow-hidden rounded-xl border border-white/[0.08] bg-zinc-950/80 ring-1 ring-inset ring-black/40 select-none touch-none sm:h-[4.5rem]"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('[data-timeline-handle]')) return
          const t = clientXToTime(e.clientX)
          onSeek(t)
          beginDrag(e, 'pan')
        }}
        role="slider"
        aria-label="Replay timeline"
        aria-valuemin={viewStart}
        aria-valuemax={viewEnd}
        aria-valuenow={currentTime}
      >
        <div className="absolute inset-0">
          {filmstripTiles.map((tile, i) => (
            <img
              key={i}
              src={tile.src}
              alt=""
              className="absolute top-0 h-full object-cover opacity-90"
              style={{ left: `${tile.leftPct}%`, width: `${tile.widthPct}%` }}
              draggable={false}
            />
          ))}
        </div>

        {!frames?.length && (
          <div className="absolute inset-0 bg-gradient-to-r from-zinc-800/80 via-zinc-700/40 to-zinc-800/80" />
        )}
        {filmstripLoading && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-zinc-950/40 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Filmstrip…
          </div>
        )}

        <div
          className="pointer-events-none absolute inset-y-0 left-0 bg-zinc-950/65"
          style={{ width: `${inPct}%` }}
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 bg-zinc-950/65"
          style={{ width: `${100 - outPct}%` }}
        />
        <div
          className="pointer-events-none absolute inset-y-0 border-y-2 border-emerald-400/35"
          style={{ left: `${inPct}%`, width: `${outPct - inPct}%` }}
        />

        <div
          data-timeline-handle
          className="absolute top-0 bottom-0 z-20 w-3 -translate-x-1/2 cursor-ew-resize rounded-sm bg-emerald-400/90 shadow-[0_0_12px_rgba(52,211,153,0.45)] ring-2 ring-emerald-300/50"
          style={{ left: `${inPct}%` }}
          onPointerDown={(e) => beginDrag(e, 'in')}
          aria-label="In point"
        />
        <div
          data-timeline-handle
          className="absolute top-0 bottom-0 z-20 w-3 -translate-x-1/2 cursor-ew-resize rounded-sm bg-cyan-300/90 shadow-[0_0_12px_rgba(103,232,249,0.35)] ring-2 ring-cyan-200/50"
          style={{ left: `${outPct}%` }}
          onPointerDown={(e) => beginDrag(e, 'out')}
          aria-label="Out point"
        />

        <div
          className="pointer-events-none absolute top-0 bottom-0 z-30 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(255,255,255,0.7)]"
          style={{ left: `${playPct}%` }}
        />
        <div
          data-timeline-handle
          className="absolute top-1/2 z-30 h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white bg-zinc-900 shadow-md active:cursor-grabbing"
          style={{ left: `${playPct}%` }}
          onPointerDown={(e) => beginDrag(e, 'playhead')}
          aria-label="Playhead"
        />
      </div>
      <p className="text-center font-mono text-[10px] tabular-nums text-zinc-600">
        View {viewStart.toFixed(1)}s – {viewEnd.toFixed(1)}s · full {duration.toFixed(1)}s
      </p>
    </div>
  )
}