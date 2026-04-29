import { useCallback, useEffect, useRef, useState } from 'react'
import { useMergedBufferObjectUrl } from '@/hooks/useVideoBuffer'
import { RangeSlider } from '@/components/ui/slider'
import { VideoSurface } from '@/components/VideoSurface'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { exportBufferTimeRange } from '@/lib/ffmpeg/export-clip'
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

  const onMeta = useCallback((e: React.SyntheticEvent<HTMLVideoElement>) => {
    const d = e.currentTarget.duration
    if (!d || isNaN(d) || d <= 0) return
    setDur(d)
    setStart(0)
    setEnd(d)
    prevR.current = [0, d]
  }, [])

  useEffect(() => {
    const v = vRef.current
    if (!v || !playing) return
    const tick = () => {
      if (v.currentTime >= end - 0.04) {
        v.currentTime = start
      }
    }
    v.addEventListener('timeupdate', tick)
    return () => v.removeEventListener('timeupdate', tick)
  }, [playing, start, end, url])

  const onRange = useCallback(
    (n: number[]) => {
      const a = n[0]!
      const b = n[1]!
      const p = prevR.current
      const s = Math.min(a, b)
      const t = Math.max(a, b)
      const v = vRef.current
      if (v) {
        if (s !== p[0]) v.currentTime = s
        else if (t !== p[1]) v.currentTime = t
      }
      setStart(s)
      setEnd(t)
      prevR.current = [s, t]
    },
    [setStart, setEnd],
  )

  const togglePlay = () => {
    const v = vRef.current
    if (!v) return
    if (playing) {
      v.pause()
      setPlaying(false)
      return
    }
    v.currentTime = start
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
      const o = await exportBufferTimeRange(frozenChunks, start, end, sourceMime, (m) => {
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
    return <p className="p-6 text-sm text-zinc-500">No buffer snapshot yet. Record for a few seconds, then return here.</p>
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-2">
      <div className="min-h-0 w-full max-w-6xl flex-1 self-center" style={{ aspectRatio: '16/9' }}>
        <div className="h-full w-full max-h-[min(78svh,900px)] overflow-hidden rounded-lg border border-zinc-800/50 bg-zinc-950/80">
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
      {dur > 0 && (
        <div className="mx-auto w-full max-w-xl space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <Label>Trim (buffer)</Label>
            <span>
              {start.toFixed(2)}s – {end.toFixed(2)}s (Δ {(end - start).toFixed(2)}s)
            </span>
          </div>
          <RangeSlider
            className="py-1"
            min={0}
            max={dur}
            step={0.05}
            value={[start, end]}
            onValueChange={onRange}
            aria-label="In and out points"
          />
        </div>
      )}
      {err && <p className="text-center text-sm text-red-400/90">{err}</p>}
      {log && <p className="text-center text-xs text-zinc-500">{log}</p>}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button type="button" variant="muted" onClick={togglePlay} disabled={dur <= 0 || exporting}>
          {playing ? 'Pause' : 'Play range'}
        </Button>
        <Button type="button" onClick={save} disabled={exporting || dur <= 0 || end - start < 0.05}>
          {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Save file
        </Button>
      </div>
    </div>
  )
}
