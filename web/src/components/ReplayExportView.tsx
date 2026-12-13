import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ReplayTimeline } from '@/components/ReplayTimeline'
import { VideoSurface } from '@/components/VideoSurface'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { exportBufferTimeRange } from '@/lib/ffmpeg/export-clip'
import { approxBufferDurationSec } from '@/lib/buffer-math'
import { buildPlayableWebm } from '@/lib/buffer-blob'
import { probeMediaTimeline } from '@/lib/media-timeline'
import { cn } from '@/lib/utils'
import { Loader2, Pause, Play, Repeat } from 'lucide-react'
import type { BufferChunk } from '@/hooks/types'

const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2] as const

type Props = {
  frozenChunks: Readonly<BufferChunk[]>
  initSegment: Blob | null
  sourceMime: string
}

/**
 * Replay player: filmstrip trim bar (zoomed around the loop), speed, optional loop, and ffmpeg export.
 * All UI times are relative to the first frame; the media timeline itself may start later than 0
 * once the rolling buffer has trimmed its head.
 */
export function ReplayExportView({ frozenChunks, initSegment, sourceMime }: Props) {
  const playable = useMemo(
    () => buildPlayableWebm(frozenChunks, initSegment, sourceMime),
    [frozenChunks, initSegment, sourceMime],
  )
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!playable || playable.blob.size === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- object URL lifetime is tied to this effect
      setUrl(null)
      return
    }
    const u = URL.createObjectURL(playable.blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [playable])

  const vRef = useRef<HTMLVideoElement | null>(null)
  const [timeline, setTimeline] = useState<{ start: number; dur: number } | null>(null)
  const [start, setStart] = useState(0)
  const [end, setEnd] = useState(0)
  const prevR = useRef<[number, number]>([0, 0])
  const [playing, setPlaying] = useState(false)
  const [loopEnabled, setLoopEnabled] = useState(true)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [currentTime, setCurrentTime] = useState(0)
  const [err, setErr] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [log, setLog] = useState<string | null>(null)

  const base = timeline?.start ?? 0
  const sliderDur = timeline?.dur ?? 0
  const clampedStart = sliderDur > 0 ? Math.min(sliderDur, Math.max(0, start)) : 0
  const clampedEnd = sliderDur > 0 ? Math.min(sliderDur, Math.max(clampedStart, end > 0 ? end : sliderDur)) : 0

  const setVideoTime = useCallback(
    (rel: number) => {
      const v = vRef.current
      if (!v) return
      v.currentTime = base + rel
      setCurrentTime(rel)
    },
    [base],
  )

  const probeGen = useRef(0)
  const onMeta = useCallback(
    (e: React.SyntheticEvent<HTMLVideoElement>) => {
      const v = e.currentTarget
      const gen = ++probeGen.current
      void probeMediaTimeline(v).then((t) => {
        if (gen !== probeGen.current) return
        const approxLen = approxBufferDurationSec(frozenChunks.length - (playable?.startIndex ?? 0))
        let next = { start: 0, dur: approxLen }
        if (t) {
          // Chrome keeps the Cluster timecodes (first frame at `startTimeSec`) yet reports buffered from 0;
          // other engines may rebase to 0. Pick whichever matches the recorded length.
          const clusterStart = playable?.startTimeSec ?? 0
          const notRebased = Math.abs(t.end - (clusterStart + approxLen)) < Math.abs(t.end - approxLen)
          const start = notRebased ? Math.min(clusterStart, t.end) : t.start
          next = { start, dur: t.end - start }
        }
        if (!(next.dur > 0)) {
          setErr('Could not read the recorded video.')
          return
        }
        setTimeline(next)
        setStart(0)
        setEnd(next.dur)
        prevR.current = [0, next.dur]
        setCurrentTime(0)
        v.currentTime = next.start
      })
    },
    [frozenChunks.length, playable],
  )

  useEffect(() => {
    const v = vRef.current
    if (v) v.playbackRate = playbackRate
  }, [playbackRate, url])

  useEffect(() => {
    const v = vRef.current
    if (!v || !timeline) return
    const onTime = () => {
      const rel = v.currentTime - base
      setCurrentTime(rel)
      if (playing && rel >= clampedEnd - 0.04) {
        if (loopEnabled) {
          v.currentTime = base + clampedStart
        } else {
          v.pause()
          setPlaying(false)
        }
      }
    }
    v.addEventListener('timeupdate', onTime)
    return () => v.removeEventListener('timeupdate', onTime)
  }, [playing, loopEnabled, clampedStart, clampedEnd, url, base, timeline])

  useEffect(() => {
    const v = vRef.current
    if (!v || playing || !timeline) return
    const rel = v.currentTime - base
    if (loopEnabled && (rel < clampedStart || rel > clampedEnd)) {
      setVideoTime(clampedStart)
    }
  }, [clampedStart, clampedEnd, loopEnabled, playing, base, timeline, setVideoTime])

  const onRange = useCallback((s: number, t: number) => {
    setStart(s)
    setEnd(t)
  }, [])

  const onRangeCommit = useCallback(
    (s: number, t: number) => {
      if (!Number.isFinite(sliderDur) || sliderDur <= 0) return
      const rs = Math.min(sliderDur, Math.max(0, Math.min(s, t)))
      const re = Math.min(sliderDur, Math.max(0, Math.max(s, t)))
      const p = prevR.current
      const target = rs !== p[0] ? rs : re !== p[1] ? re : null
      if (target !== null && Number.isFinite(target) && target >= 0) {
        setVideoTime(target)
      }
      prevR.current = [rs, re]
    },
    [sliderDur, setVideoTime],
  )

  const seek = useCallback(
    (t: number) => {
      setVideoTime(Math.max(0, Math.min(sliderDur, t)))
    },
    [sliderDur, setVideoTime],
  )

  const togglePlay = () => {
    const v = vRef.current
    if (!v || !timeline) return
    if (playing) {
      v.pause()
      setPlaying(false)
      return
    }
    const rel = v.currentTime - base
    if (loopEnabled && (rel < clampedStart || rel >= clampedEnd - 0.05)) {
      setVideoTime(clampedStart)
    }
    void v.play().then(() => setPlaying(true)).catch(() => {})
  }

  const cycleSpeed = () => {
    setPlaybackRate((r) => {
      const i = PLAYBACK_RATES.findIndex((x) => Math.abs(x - r) < 0.001)
      return PLAYBACK_RATES[(Math.max(0, i) + 1) % PLAYBACK_RATES.length]!
    })
  }

  const save = async () => {
    if (!frozenChunks.length) return
    setErr(null)
    setLog('Loading ffmpeg…')
    setExporting(true)
    try {
      const o = await exportBufferTimeRange(
        frozenChunks,
        initSegment,
        clampedStart,
        clampedEnd,
        sourceMime,
        (m) => {
          if (m.includes('Error') || m.includes('error')) {
            setLog(m.slice(0, 120))
          }
        },
      )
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
            data-testid="replay-video"
            src={url}
            onLoadedMetadata={onMeta}
            controls={false}
            autoPlay={false}
            className="h-full w-full"
            muted={false}
            onPause={() => setPlaying(false)}
            onVideoEl={(el) => {
              vRef.current = el
            }}
          />
        </div>
      </div>
      {sliderDur > 0 ? (
        <div className="dpr-card mx-auto w-full max-w-4xl space-y-3 px-3 py-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <Label className="text-zinc-400">Loop range</Label>
            <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
              {clampedStart.toFixed(2)}s – {clampedEnd.toFixed(2)}s · Δ {(clampedEnd - clampedStart).toFixed(2)}s ·
              playhead {currentTime.toFixed(2)}s
            </span>
          </div>
          <ReplayTimeline
            url={url}
            mediaStartSec={base}
            duration={sliderDur}
            rangeStart={clampedStart}
            rangeEnd={clampedEnd}
            currentTime={currentTime}
            onRangeChange={onRange}
            onRangeCommit={onRangeCommit}
            onSeek={seek}
          />
        </div>
      ) : (
        !err && (
          <p className="flex items-center justify-center gap-2 text-xs text-zinc-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Reading recording…
          </p>
        )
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
          className="min-w-[2.75rem] border border-white/5 px-3"
          onClick={togglePlay}
          disabled={sliderDur <= 0 || exporting}
          aria-label={playing ? 'Pause' : 'Play'}
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </Button>
        <Button
          type="button"
          variant="muted"
          className={cn(
            'min-w-[3.5rem] border border-white/5 font-mono text-xs tabular-nums',
            playbackRate !== 1 && 'text-emerald-300',
          )}
          onClick={cycleSpeed}
          disabled={exporting}
          aria-label={`Playback speed ${playbackRate}x`}
        >
          {playbackRate}×
        </Button>
        <Button
          type="button"
          variant="muted"
          className={cn(
            'min-w-[2.75rem] border border-white/5',
            loopEnabled && 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-400/30',
          )}
          onClick={() => setLoopEnabled((v) => !v)}
          disabled={exporting}
          aria-pressed={loopEnabled}
          aria-label={loopEnabled ? 'Loop enabled' : 'Loop disabled'}
        >
          <Repeat className="h-4 w-4" />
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