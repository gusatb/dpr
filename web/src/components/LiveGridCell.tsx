import { useLayoutEffect, useRef, type RefObject } from 'react'
import { useUiStore, type LiveLayout } from '@/store/uiStore'
import { Label } from '@/components/ui/label'
import { UI_DVR_BASELINE_SEC } from '@/lib/buffer-math'
import { VideoSurface } from '@/components/VideoSurface'
import { cn } from '@/lib/utils'

const DELAY_STEP = 0.5

type Cell = {
  index: 0 | 1 | 2 | 3
  showInLayout: boolean
  layout: LiveLayout
  mseSrc: string | null
  localStream: MediaStream | null
  /** Register the MSE consumer `<video>` for shared per-frame sync (live edge read once for all cells). */
  onMseVideoAttached?: (index: 0 | 1 | 2 | 3, el: HTMLVideoElement | null) => void
  /** True for the one visible cell with the smallest delay (ties → lowest index). */
  audioUnmuted: boolean
  /** When true, both surfaces stay muted (hidden keep-alive live tree). */
  forceMuteAudio?: boolean
  onPlayhead: (i: 0 | 1 | 2 | 3, sec: number) => void
  /** Configured rolling-buffer cap from settings (minutes × 60), not the current fill level. */
  maxBufferDelaySec: number
}

/**
 * One grid MSE slot: a dedicated `&lt;video src=blob:MediaSource&gt;` and delay control when shown.
 * In 1×2 layout, the bottom two slot videos stay mounted (off-screen) so all four `MediaSource`s keep a consumer.
 * The MSE `VideoSurface` stays in one subtree so layout / delay toggles do not remount it (avoids broken blob: URLs).
 */
export function LiveGridCell({
  index,
  showInLayout,
  layout,
  mseSrc,
  localStream,
  onMseVideoAttached,
  audioUnmuted,
  forceMuteAudio = false,
  onPlayhead,
  maxBufferDelaySec,
}: Cell) {
  const cellDelaysSec = useUiStore((s) => s.cellDelaysSec)
  const delaySec = cellDelaysSec[index] ?? 0
  const useDirectStream = showInLayout && delaySec < UI_DVR_BASELINE_SEC / 2 && !!localStream
  const setDelay = useUiStore((s) => s.setCellDelay)
  const vRef = useRef<HTMLVideoElement | null>(null) as RefObject<HTMLVideoElement | null>

  useLayoutEffect(() => {
    onMseVideoAttached?.(index, vRef.current)
    return () => {
      onMseVideoAttached?.(index, null)
    }
  }, [index, mseSrc, onMseVideoAttached])

  const reportTime = () => {
    const v = vRef.current
    if (!v) return
    const t = v.currentTime
    if (Number.isFinite(t) && t >= 0) onPlayhead(index, t)
  }

  const mseConsumerVideo = (
    <VideoSurface
      data-testid={`live-grid-video-${index}`}
      data-mse-grid-slot={String(index)}
      className={cn(
        'absolute inset-0 h-full w-full object-contain',
        useDirectStream && 'left-0 top-0 h-[2px] w-[2px] opacity-0',
      )}
      videoRef={vRef}
      src={mseSrc}
      muted={forceMuteAudio || useDirectStream || !audioUnmuted}
      playsInline
      autoPlay
      onTimeUpdate={reportTime}
    />
  )

  const directStreamVideo = useDirectStream ? (
    <VideoSurface
      data-testid={`live-direct-video-${index}`}
      className="absolute inset-0 h-full w-full object-contain"
      stream={localStream}
      muted={forceMuteAudio || !audioUnmuted}
      playsInline
      autoPlay
    />
  ) : null

  return (
    <div
      className={cn(
        !showInLayout &&
          'pointer-events-none fixed left-0 top-0 h-[2px] w-[2px] overflow-hidden opacity-[0.02]',
        showInLayout &&
          (layout === '1x1' || layout === '1x2') &&
          'flex min-h-0 min-w-0 w-full flex-1 flex-col',
        showInLayout &&
          layout === '2x2' &&
          'flex min-h-0 min-w-0 flex-1 flex-col sm:basis-1/2 sm:max-w-[50%] lg:max-w-none',
      )}
      aria-hidden={!showInLayout || undefined}
    >
      <div
        className={cn(
          'relative w-full min-h-0 overflow-hidden bg-zinc-950/90',
          showInLayout &&
            (layout === '1x1' || layout === '1x2') &&
            'dpr-card flex min-h-0 w-full flex-1 items-center justify-center border-white/[0.08] bg-zinc-950/60',
          showInLayout &&
            layout === '2x2' &&
            'dpr-card flex min-h-0 w-full flex-1 items-center justify-center border-white/[0.08] bg-zinc-950/60',
          !showInLayout && 'h-full w-full',
        )}
      >
        <div
          className={cn(
            'relative min-h-0 w-full max-w-full overflow-hidden',
            showInLayout && 'aspect-video',
            showInLayout &&
              layout === '1x1' &&
              'max-h-[min(calc(100svh-10rem),1080px)]',
            showInLayout &&
              layout === '1x2' &&
              'max-h-[min(48svh,640px)] md:max-h-[min(calc(100svh-10rem),1080px)]',
            showInLayout &&
              layout === '2x2' &&
              'h-full max-h-full',
          )}
        >
          {mseConsumerVideo}
          {directStreamVideo}
        </div>
      </div>
      {showInLayout && (
        <div className="mt-2 w-full min-w-0 max-w-sm space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-zinc-500">
            <Label className="shrink-0" htmlFor={`delay-cell-${index}`}>
              Delay (cell {index + 1})
            </Label>
            <div className="flex items-center gap-1">
              <input
                id={`delay-cell-${index}`}
                type="number"
                className="dpr-input h-9 w-28 min-w-0 px-3 text-right text-sm tabular-nums"
                min={0}
                max={maxBufferDelaySec}
                step={DELAY_STEP}
                value={delaySec}
                onChange={(e) => {
                  if (e.target.value === '') return
                  const raw = e.target.valueAsNumber
                  if (Number.isFinite(raw)) setDelay(index, raw, maxBufferDelaySec)
                }}
                onBlur={(e) => {
                  const raw = e.target.valueAsNumber
                  if (Number.isFinite(raw)) setDelay(index, raw, maxBufferDelaySec)
                }}
                inputMode="decimal"
                aria-label={`Delay in seconds, cell ${index + 1}, max buffer ${maxBufferDelaySec}`}
              />
              <span className="shrink-0 text-zinc-500" title={`Buffer max ${maxBufferDelaySec}s`}>
                / {maxBufferDelaySec}s
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
