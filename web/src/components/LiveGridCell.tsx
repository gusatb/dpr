import { useLayoutEffect, useRef, type RefObject } from 'react'
import { useUiStore, type LiveLayout } from '@/store/uiStore'
import { Label } from '@/components/ui/label'
import { mseSeekTimeFromDelay } from '@/lib/buffer-math'
import { VideoSurface } from '@/components/VideoSurface'
import { cn } from '@/lib/utils'

const DELAY_MAX = 15
const DELAY_STEP = 0.5

type Cell = {
  index: 0 | 1 | 2 | 3
  showInLayout: boolean
  layout: LiveLayout
  mseSrc: string | null
  getMseLiveEdgeSec: () => number
  getMseBufferedStartSec: () => number
  /** True for the one visible cell with the smallest delay (ties → lowest index). */
  audioUnmuted: boolean
  onPlayhead: (i: 0 | 1 | 2 | 3, sec: number) => void
}

/**
 * One grid MSE slot: a dedicated `&lt;video src=blob:MediaSource&gt;` and delay control when shown.
 * In 1×2 layout, the bottom two slot videos stay mounted (off-screen) so all four `MediaSource`s keep a consumer.
 */
export function LiveGridCell({
  index,
  showInLayout,
  layout,
  mseSrc,
  getMseLiveEdgeSec,
  getMseBufferedStartSec,
  audioUnmuted,
  onPlayhead,
}: Cell) {
  const cellDelaysSec = useUiStore((s) => s.cellDelaysSec)
  const delaySec = cellDelaysSec[index] ?? 0
  const setDelay = useUiStore((s) => s.setCellDelay)
  const vRef = useRef<HTMLVideoElement | null>(null) as RefObject<HTMLVideoElement | null>

  useLayoutEffect(() => {
    if (!mseSrc) return
    let cancelled = false
    const tick = () => {
      if (cancelled) return
      const v2 = vRef.current
      if (!v2) return
      const le = getMseLiveEdgeSec()
      if (!Number.isFinite(le) || le < 0.1) {
        requestAnimationFrame(tick)
        return
      }
      const t = mseSeekTimeFromDelay(le, delaySec, getMseBufferedStartSec())
      v2.currentTime = t
      void v2.play().catch(() => {})
    }
    const id = requestAnimationFrame(tick)
    return () => {
      cancelled = true
      window.cancelAnimationFrame(id)
    }
  }, [mseSrc, delaySec, getMseLiveEdgeSec, getMseBufferedStartSec])

  const reportTime = () => {
    const v = vRef.current
    if (!v) return
    const t = v.currentTime
    if (Number.isFinite(t) && t >= 0) onPlayhead(index, t)
  }

  const video = (
    <VideoSurface
      data-testid={`live-grid-video-${index}`}
      data-mse-grid-slot={String(index)}
      className="absolute inset-0 h-full w-full object-contain"
      videoRef={vRef}
      src={mseSrc}
      muted={!audioUnmuted}
      playsInline
      autoPlay
      onTimeUpdate={reportTime}
    />
  )

  if (!showInLayout) {
    return (
      <div
        className="pointer-events-none fixed left-0 top-0 h-[2px] w-[2px] overflow-hidden opacity-[0.02]"
        aria-hidden
      >
        {video}
      </div>
    )
  }

  return (
    <div
      className={
        layout === '1x2'
          ? 'flex w-full min-w-0 max-w-2xl flex-1 flex-col'
          : 'flex min-h-0 min-w-0 flex-1 flex-col sm:basis-1/2 sm:max-w-[50%] lg:max-w-none'
      }
    >
      <div
        className={cn(
          'relative w-full flex-1 min-h-[0] aspect-video max-h-[min(56svh,720px)] overflow-hidden rounded-lg border border-zinc-800/60 bg-zinc-950/80',
        )}
        style={{ aspectRatio: '16 / 9' }}
      >
        {video}
      </div>
      <div className="mt-2 w-full min-w-0 max-w-sm space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-zinc-500">
          <Label className="shrink-0" htmlFor={`delay-cell-${index}`}>
            Delay (cell {index + 1})
          </Label>
          <div className="flex items-center gap-1">
            <input
              id={`delay-cell-${index}`}
              type="number"
              className="h-9 w-28 min-w-0 rounded-md border border-zinc-600/80 bg-zinc-900/90 px-2 text-right text-sm text-zinc-100 tabular-nums"
              min={0}
              max={DELAY_MAX}
              step={DELAY_STEP}
              value={delaySec}
              onChange={(e) => {
                if (e.target.value === '') return
                const raw = e.target.valueAsNumber
                if (Number.isFinite(raw)) setDelay(index, raw)
              }}
              inputMode="decimal"
              aria-label={`Delay in seconds, cell ${index + 1}`}
            />
            <span className="shrink-0 text-zinc-500">s</span>
          </div>
        </div>
      </div>
    </div>
  )
}
