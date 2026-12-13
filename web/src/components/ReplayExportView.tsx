import { useCallback, useEffect, useRef, useState } from 'react'
import { useMergedBufferObjectUrl } from '@/hooks/useVideoBuffer'
import { RangeSlider } from '@/components/ui/slider'
import { VideoSurface } from '@/components/VideoSurface'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { exportBufferTimeRange } from '@/lib/ffmpeg/export-clip'
import { approxBufferDurationSec } from '@/lib/buffer-math'
import { Loader2 } from 'lucide-react'
import type { BufferChunk } from '@/hooks/types'

type Props = {
  frozenChunks: Readonly<BufferChunk[]>
  sourceMime: string
}

/**
 * One large video driven by a blob URL, dual-thumb trim, loop play inside [in,out], and ffmpeg export
 * of only the blob subset that matches the time range.
 */
export function ReplayExportView({ frozenChunks, sourceMime }: Props) {
  const url = useMergedBufferObjectUrl(frozenChunks, sourceMime)
  const vRef = useRef<HTMLVideoElement | null>(null)
  const [dur, setDur] = useState(0)
  const [start, setStart] = useState(0)
  const [end, setEnd] = useState(0)
  const prevR = useRef<[number, number]>([0, 0])
  const [playing, setPlaying] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [log, setLog] = useState<string | null>(null)
  const fallbackDur = approxBufferDurationSec(frozenChunks.length)
  const sliderDur = Number.isFinite(dur) && dur > 0 ? dur : fallbackDur
  const clampedStart = sliderDur > 0 ? Math.min(sliderDur, Math.max(0, start)) : 0
  const clampedEnd = sliderDur > 0 ? Math.min(sliderDur, Math.max(clampedStart, end > 0 ? end : sliderDur)) : 0

  const onMeta = useCallback((e: React.SyntheticEvent<HTMLVideoElement>) => {
    const d = e.currentTarget.duration
    if (!Number.isFinite(d) || d <= 0) return
    setDur(d)
    setStart(0)
    setEnd(d)
    prevR.current = [0, d]
  }, [])

  useEffect(() => {
    const v = vRef.current
    if (!v || !playing) return
    const tick = () => {
      if (v.currentTime >= clampedEnd - 0.04) {
        v.currentTime = clampedStart
      }
    }
    v.addEventListener('timeupdate', tick)
    return () => v.removeEventListener('timeupdate', tick)
  }, [playing, clampedStart, clampedEnd, url])

  const onRange = useCallback(
    (n: number[]) => {
      const a = n[0]
      const b = n[1]
      if (!Number.isFinite(a) || !Number.isFinite(b)) return
      const s = Math.min(a, b)
      const t = Math.max(a, b)
      setStart(s)
      setEnd(t)
    },
    [setStart, setEnd],
  )

  const onRangeCommit = useCallback((n: number[]) => {
    const a = n[0]
    const b = n[1]
    if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(sliderDur) || sliderDur <= 0) return
    const s = Math.min(sliderDur, Math.max(0, Math.min(a, b)))
    const t = Math.min(sliderDur, Math.max(0, Math.max(a, b)))
    const p = prevR.current
    const v = vRef.current
    if (v) {
      const target = s !== p[0] ? s : t !== p[1] ? t : null
      if (target !== null && Number.isFinite(target) && target >= 0) {
        v.currentTime = target
      }
    }
    prevR.current = [s, t]
  }, [sliderDur])

  const togglePlay = () => {
    const v = vRef.current
    if (!v) return
    if (playing) {
      v.pause()
      setPlaying(false)
      return
    }
    if (Number.isFinite(clampedStart) && clampedStart >= 0) v.currentTime = clampedStart
    const p = v.play()
    if (p && typeof p.then === 'function') {
      p.then(() => setPlaying(true)).catch(() => {})
    } else {
      setPlaying(true)
    }
  }

  const save = async () => {
    if (!frozenChunks.length) return
    setErr(null)
    setLog('Loading ffmpeg…')
    setExporting(true)
    try {
      const o = await exportBufferTimeRange(frozenChunks, clampedStart, clampedEnd, sourceMime, (m) => {
        if (m.includes('Error') || m.includes('error')) {
          setLog(m.slice(0, 120))
        }
      })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(o.blob)
      a.download = o.filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setExporting(false)
      setLog(null)
    }
  }

  if (!url) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-6 sm:p-10">
        <div className="dpr-card max-w-md px-8 py-10 text-center">
          <p className="text-sm font-medium text-zinc-200">No snapshot yet</p>
          <p className="mt-2 text-xs leading-relaxed text-zinc-500">
            Record in Live mode for a few seconds, then open Replay again to trim and export.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-3 sm:p-4">
      <div className="flex min-h-0 w-full max-w-[min(100%,96rem)] flex-1 flex-col items-center justify-center self-center">
        <div className="dpr-card aspect-video h-full w-full max-h-[min(calc(100svh-10rem),1080px)] overflow-hidden border-white/[0.08] bg-zinc-950/60">
          <VideoSurface
            src={url}
            onLoadedMetadata={onMeta}
            controls={false}
            className="h-full w-full"
            muted={false}
            onVideoEl={(el) => {
              vRef.current = el
            }}
          />
        </div>
      </div>
      {sliderDur > 0 && (
        <div className="dpr-card mx-auto w-full max-w-xl space-y-3 px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <Label className="text-zinc-400">Trim range</Label>
            <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
              {clampedStart.toFixed(2)}s – {clampedEnd.toFixed(2)}s · Δ {(clampedEnd - clampedStart).toFixed(2)}s
            </span>
          </div>
          <RangeSlider
            className="py-1.5"
            min={0}
            max={sliderDur}
            step={0.05}
            value={[clampedStart, clampedEnd]}
            onValueChange={onRange}
            onValueCommit={onRangeCommit}
            aria-label="In and out points"
          />
        </div>
      )}
      {err && (
        <p className="mx-auto max-w-xl rounded-xl border border-red-500/25 bg-red-950/40 px-4 py-3 text-center text-sm text-red-200/90">
          {err}
        </p>
      )}
      {log && <p className="text-center text-xs text-zinc-500">{log}</p>}
      <div className="flex flex-wrap items-center justify-center gap-2 pb-2">
        <Button
          type="button"
          variant="muted"
          className="min-w-[8.5rem] border border-white/5"
          onClick={togglePlay}
          disabled={sliderDur <= 0 || exporting}
        >
          {playing ? 'Pause' : 'Play range'}
        </Button>
        <Button
          type="button"
          className="min-w-[8.5rem] shadow-lg shadow-emerald-900/20"
          onClick={save}
          disabled={exporting || sliderDur <= 0 || clampedEnd - clampedStart < 0.05}
        >
          {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Export clip
        </Button>
      </div>
    </div>
  )
}
