import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { useUiStore, type LiveLayout } from '@/store/uiStore'
import { cn } from '@/lib/utils'
import { LiveGridCell } from '@/components/LiveGridCell'
import { Button } from '@/components/ui/button'
import { Columns2, LayoutGrid, Square } from 'lucide-react'
import { dvrOffsetFromUiDelay, mseSeekTimeFromDelay, UI_DVR_BASELINE_SEC } from '@/lib/buffer-math'
import { isCellVisibleInLayout } from '@/lib/live-layout'
import type { MseVideoSrcTuple } from '@/hooks/useVideoBuffer'

const INDICES: (0 | 1 | 2 | 3)[] = [0, 1, 2, 3]

/** Rare maintenance pass — same live-edge snapshot for all slots (keeps offsets aligned). */
const MSE_SYNC_INTERVAL_MS = 450
/** Only seek on the interval when this far off (avoids fighting decode / chunk jitter). */
const MSE_MAINTENANCE_DRIFT_SEC = 0.55

function snapAllMseVideos(
  els: (HTMLVideoElement | null)[],
  delays: readonly [number, number, number, number],
  getLe: () => number,
  getBuf: () => number,
  opts: { force: boolean; driftThreshold: number },
) {
  const le = getLe()
  const bufStart = getBuf()
  if (!Number.isFinite(le) || le < 0.1) return
  for (let slot = 0; slot < 4; slot += 1) {
    const v = els[slot]
    if (!v) continue
    const ui = delays[slot] ?? 0
    const dvr = dvrOffsetFromUiDelay(ui)
    const target = mseSeekTimeFromDelay(le, dvr, bufStart)
    if (!Number.isFinite(target) || target < 0) continue
    const drift = target - v.currentTime
    if (opts.force || Math.abs(drift) > opts.driftThreshold) {
      v.currentTime = target
      void v.play().catch(() => {})
    }
  }
}

type Props = {
  mseVideoSrc: MseVideoSrcTuple
  localStream: MediaStream | null
  getMseLiveEdgeSec: () => number
  getMseBufferedStartSec: () => number
  reportMseMinCurrentTime: (sec: number) => void
  /** Approximate seconds currently in the rolling buffer (chunk count × timeslice). */
  bufferDurationSecApprox: number
  /** When live UI is kept mounted but hidden (e.g. replay mode), mute every cell so audio is not doubled. */
  muteAllAudio?: boolean
}

export function LiveAnalysisView({
  mseVideoSrc,
  localStream,
  getMseLiveEdgeSec,
  getMseBufferedStartSec,
  reportMseMinCurrentTime,
  bufferDurationSecApprox,
  muteAllAudio = false,
}: Props) {
  const mseSlot0 = mseVideoSrc[0]
  const mseSlot1 = mseVideoSrc[1]
  const mseSlot2 = mseVideoSrc[2]
  const mseSlot3 = mseVideoSrc[3]

  const liveLayout = useUiStore((s) => s.liveLayout)
  const setLiveLayout = useUiStore((s) => s.setLiveLayout)
  const setCellDelay = useUiStore((s) => s.setCellDelay)
  const cellDelays = useUiStore((s) => s.cellDelaysSec)
  const d0 = cellDelays[0] ?? 0
  const d1 = cellDelays[1] ?? 0
  const d2 = cellDelays[2] ?? 0
  const d3 = cellDelays[3] ?? 0

  const phRef = useRef<[number, number, number, number]>([
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
  ])

  useEffect(() => {
    phRef.current = [
      Number.POSITIVE_INFINITY,
      Number.POSITIVE_INFINITY,
      Number.POSITIVE_INFINITY,
      Number.POSITIVE_INFINITY,
    ]
  }, [mseSlot0, mseSlot1, mseSlot2, mseSlot3])

  const mseVideoElsRef = useRef<(HTMLVideoElement | null)[]>([null, null, null, null])
  const onMseVideoAttached = useCallback((slot: 0 | 1 | 2 | 3, el: HTMLVideoElement | null) => {
    mseVideoElsRef.current[slot] = el
  }, [])

  useLayoutEffect(() => {
    snapAllMseVideos(mseVideoElsRef.current, [d0, d1, d2, d3], getMseLiveEdgeSec, getMseBufferedStartSec, {
      force: true,
      driftThreshold: 0,
    })
  }, [d0, d1, d2, d3, mseSlot0, mseSlot1, mseSlot2, mseSlot3, getMseLiveEdgeSec, getMseBufferedStartSec])

  useLayoutEffect(() => {
    const id = window.setInterval(() => {
      snapAllMseVideos(
        mseVideoElsRef.current,
        useUiStore.getState().cellDelaysSec,
        getMseLiveEdgeSec,
        getMseBufferedStartSec,
        { force: false, driftThreshold: MSE_MAINTENANCE_DRIFT_SEC },
      )
    }, MSE_SYNC_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [getMseLiveEdgeSec, getMseBufferedStartSec])

  const onPlayhead = useCallback(
    (i: 0 | 1 | 2 | 3, sec: number) => {
      if (!Number.isFinite(sec) || sec < 0) return
      const p = phRef.current
      p[i] = sec
      const m = Math.min(p[0]!, p[1]!, p[2]!, p[3]!)
      if (Number.isFinite(m) && m < 1e9) {
        reportMseMinCurrentTime(m)
      }
    },
    [reportMseMinCurrentTime],
  )

  const mseBufferedSpan = Math.max(0, getMseLiveEdgeSec() - getMseBufferedStartSec())
  const delayCapSec =
    mseBufferedSpan > 0.1
      ? Math.min(bufferDurationSecApprox, mseBufferedSpan + UI_DVR_BASELINE_SEC)
      : bufferDurationSecApprox
  const maxDelaySec = Math.floor(Math.max(0, delayCapSec) * 2) / 2

  useEffect(() => {
    const delays = useUiStore.getState().cellDelaysSec
    delays.forEach((d, i) => {
      if (d > maxDelaySec) setCellDelay(i as 0 | 1 | 2 | 3, maxDelaySec, maxDelaySec)
    })
  }, [maxDelaySec, setCellDelay])

  const visible = (i: 0 | 1 | 2 | 3) => isCellVisibleInLayout(i, liveLayout)

  const withDel = [0, 1, 2, 3]
    .map((i) => i as 0 | 1 | 2 | 3)
    .filter(visible)
    .map((i) => ({ i, d: cellDelays[i] ?? 0 }))
  withDel.sort((a, b) => (a.d !== b.d ? a.d - b.d : a.i - b.i))
  const unmutedIndex = (withDel[0]?.i ?? 0) as 0 | 1 | 2 | 3

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-4 p-3 sm:p-4">
      <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs font-medium text-zinc-500">Grid layout</p>
        <div
          className="dpr-card inline-flex self-start rounded-xl p-1 sm:self-auto"
          role="group"
          aria-label="Layout"
        >
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setLiveLayout('1x1')}
            className={cn(
              'h-9 gap-2 rounded-lg px-3 text-xs font-medium',
              liveLayout === '1x1' && 'bg-zinc-800/90 text-white shadow-sm ring-1 ring-white/10',
            )}
            aria-pressed={liveLayout === '1x1'}
          >
            <Square className="h-4 w-4" aria-hidden />
            1×1
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setLiveLayout('1x2')}
            className={cn(
              'h-9 gap-2 rounded-lg px-3 text-xs font-medium',
              liveLayout === '1x2' && 'bg-zinc-800/90 text-white shadow-sm ring-1 ring-white/10',
            )}
            aria-pressed={liveLayout === '1x2'}
          >
            <Columns2 className="h-4 w-4" aria-hidden />
            1×2
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setLiveLayout('2x2')}
            className={cn(
              'h-9 gap-2 rounded-lg px-3 text-xs font-medium',
              liveLayout === '2x2' && 'bg-zinc-800/90 text-white shadow-sm ring-1 ring-white/10',
            )}
            aria-pressed={liveLayout === '2x2'}
          >
            <LayoutGrid className="h-4 w-4" aria-hidden />
            2×2
          </Button>
        </div>
      </div>

      <div
        className={cn(
          'flex w-full min-h-0 flex-1 flex-col items-stretch gap-3',
          liveLayout === '1x1' &&
            'min-h-0 max-h-[min(calc(100svh-8rem),1200px)] flex-1 items-stretch justify-stretch',
          liveLayout === '1x2' &&
            'min-h-0 max-h-[min(calc(100svh-8rem),1200px)] justify-stretch md:flex-row md:items-stretch',
          liveLayout === '2x2' &&
            'justify-center md:grid md:max-h-[min(calc(100svh-8rem),1100px)] md:grid-cols-2 md:place-items-stretch',
        )}
      >
        {INDICES.map((i) => (
          <LiveGridCell
            key={i}
            index={i}
            showInLayout={visible(i)}
            mseSrc={mseVideoSrc[i] ?? null}
            localStream={localStream}
            onMseVideoAttached={onMseVideoAttached}
            audioUnmuted={i === unmutedIndex}
            forceMuteAudio={muteAllAudio}
            onPlayhead={onPlayhead}
            layout={liveLayout as LiveLayout}
            maxDelaySec={maxDelaySec}
          />
        ))}
      </div>
    </div>
  )
}
