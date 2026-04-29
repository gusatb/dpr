import { useCallback, useEffect, useRef } from 'react'
import { useUiStore, type LiveLayout } from '@/store/uiStore'
import { cn } from '@/lib/utils'
import { LiveGridCell } from '@/components/LiveGridCell'
import { Button } from '@/components/ui/button'
import { Columns2, LayoutGrid } from 'lucide-react'
import type { MseVideoSrcTuple } from '@/hooks/useVideoBuffer'

const INDICES: (0 | 1 | 2 | 3)[] = [0, 1, 2, 3]

type Props = {
  mseVideoSrc: MseVideoSrcTuple
  getMseLiveEdgeSec: () => number
  getMseBufferedStartSec: () => number
  reportMseMinCurrentTime: (sec: number) => void
}

export function LiveAnalysisView({
  mseVideoSrc,
  getMseLiveEdgeSec,
  getMseBufferedStartSec,
  reportMseMinCurrentTime,
}: Props) {
  const liveLayout = useUiStore((s) => s.liveLayout)
  const setLiveLayout = useUiStore((s) => s.setLiveLayout)
  const cellDelays = useUiStore((s) => s.cellDelaysSec)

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
  }, [mseVideoSrc[0], mseVideoSrc[1], mseVideoSrc[2], mseVideoSrc[3]])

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

  const visible = (i: 0 | 1 | 2 | 3) => (liveLayout === '1x2' ? i < 2 : true)

  const withDel = [0, 1, 2, 3]
    .map((i) => i as 0 | 1 | 2 | 3)
    .filter(visible)
    .map((i) => ({ i, d: cellDelays[i] ?? 0 }))
  withDel.sort((a, b) => (a.d !== b.d ? a.d - b.d : a.i - b.i))
  const unmutedIndex = (withDel[0]?.i ?? 0) as 0 | 1 | 2 | 3

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-3 p-2">
      <div
        className="flex items-center justify-center"
        role="group"
        aria-label="Layout"
      >
        <div className="inline-flex rounded-md border border-zinc-800/60 bg-zinc-900/40 p-0.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setLiveLayout('1x2')}
            className={cn(
              'h-7 gap-1.5 text-xs',
              liveLayout === '1x2' && 'bg-white/8 text-zinc-100',
            )}
            aria-pressed={liveLayout === '1x2'}
          >
            <Columns2 className="h-3.5 w-3.5" />
            1×2
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setLiveLayout('2x2')}
            className={cn('h-7 gap-1.5 text-xs', liveLayout === '2x2' && 'bg-white/8 text-zinc-100')}
            aria-pressed={liveLayout === '2x2'}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            2×2
          </Button>
        </div>
      </div>

      <div
        className={cn(
          'flex w-full min-h-0 flex-1 flex-col items-stretch justify-center gap-2',
          liveLayout === '1x2' && 'md:flex-row md:items-stretch',
          liveLayout === '2x2' && 'md:grid md:max-h-[min(100svh,1000px)] md:grid-cols-2 md:place-items-stretch',
        )}
      >
        {INDICES.map((i) => (
          <LiveGridCell
            key={i}
            index={i}
            showInLayout={visible(i)}
            mseSrc={mseVideoSrc[i] ?? null}
            getMseLiveEdgeSec={getMseLiveEdgeSec}
            getMseBufferedStartSec={getMseBufferedStartSec}
            audioUnmuted={i === unmutedIndex}
            onPlayhead={onPlayhead}
            layout={liveLayout as LiveLayout}
          />
        ))}
      </div>
    </div>
  )
}
