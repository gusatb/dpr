/* getUserMedia + MediaRecorder: effects set loading, trim, and blob-URL state intentionally */
/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useSettingsStore } from '@/store/settingsStore'
import { CHUNK_TIMESLICE_MS, LIVE_MERGED_REBUILD_MS } from '@/hooks/chunk-constants'
import type { BufferChunk } from '@/hooks/types'
import { approxBufferDurationSec } from '@/lib/buffer-math'
import { buildConcatenatedBuffer } from '@/lib/buffer-blob'
import { trimToWindow } from '@/lib/trim-buffer-chunks'
import { findFirstCluster, startsWithEbmlHeader } from '@/lib/webm-cluster'
import { MseWebmPipeline, mseTypeFromRecorderMime } from '@/lib/mse/mseWebmPipeline'

const MSE_SLOT_COUNT = 4

export type MseVideoSrcTuple = [string | null, string | null, string | null, string | null]

const preferredTypes = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp8',
  'video/webm',
] as const

const preferredVideoOnlyTypes = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'] as const

/** MSE rejects an init segment that lacks a track named in the SourceBuffer codecs, so match the stream. */
function pickMimeType(hasAudio: boolean): string {
  for (const t of hasAudio ? preferredTypes : preferredVideoOnlyTypes) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) {
      return t
    }
  }
  return 'video/webm'
}

let chunkKey = 0
function nextChunkId() {
  chunkKey += 1
  return `c-${typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(chunkKey)}`
}

type UseVideoBufferResult = {
  localStream: MediaStream | null
  mediaError: string | null
  isRecording: boolean
  isPaused: boolean
  setRecordingPaused: (paused: boolean) => void
  /** MIME used by the active recorder — forward to merged blob for correct typing. */
  effectiveMime: string
  /**
   * Four independent `MediaSource` `blob:` URLs — one per grid slot. The same recorder chunks are
   * `appendBuffer`’d to all; each &lt;video&gt; plays at its own `currentTime` (delay) without a shared decoder.
   */
  mseVideoSrc: MseVideoSrcTuple
  getMseLiveEdgeSec: () => number
  getMseBufferedStartSec: () => number
  /** Set each frame to the min `currentTime` across all live cells so `SourceBuffer.remove` stays safe. */
  reportMseMinCurrentTime: (sec: number) => void
  /** Ordered chunks (oldest at index 0, newest at end) — export/replay; parallel to the MSE append log. */
  chunks: BufferChunk[]
  /** WebM header bytes (before the first Cluster); needed once the header chunk is trimmed away. */
  initSegment: Blob | null
  bufferDurationSecApprox: number
  isInitializing: boolean
}

/**
 * `getUserMedia` + rolling `MediaRecorder` with a fixed timeslice. The chunk array is size-bounded
 * by `bufferDurationMinutes` in the zustand settings store. Discarded chunks’ optional object URLs
 * are revoked; merged `<video src>` helpers must revoke the previous combined blob URL (see
 * `useMergedBufferObjectUrl`) so large sessions do not OOM the tab.
 */
export function useVideoBuffer(): UseVideoBufferResult {
  const baseId = useId()
  const bufferDurationMinutes = useSettingsStore((s) => s.bufferDurationMinutes)
  const maxBufferMs = bufferDurationMinutes * 60_000
  const maxBufferMsRef = useRef(maxBufferMs)
  const bufferDurationMinRef = useRef(bufferDurationMinutes)
  const mseListRef = useRef<MseWebmPipeline[]>([])
  const minMsePlaybackTimeRef = useRef(Number.POSITIVE_INFINITY)
  useEffect(() => {
    maxBufferMsRef.current = maxBufferMs
  }, [maxBufferMs])
  useEffect(() => {
    bufferDurationMinRef.current = bufferDurationMinutes
  }, [bufferDurationMinutes])

  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [mediaError, setMediaError] = useState<string | null>(null)
  const [isRecording, setIsRecording] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [chunks, setChunks] = useState<BufferChunk[]>([])
  const [isInitializing, setIsInitializing] = useState(true)
  const [effectiveMime, setEffectiveMime] = useState('video/webm')
  const [mseVideoSrc, setMseVideoSrc] = useState<MseVideoSrcTuple>([null, null, null, null])
  const [initSegment, setInitSegment] = useState<Blob | null>(null)

  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const isPausedRef = useRef(false)
  const mimeTypeRef = useRef('video/webm')
  const fragmentQueueRef = useRef<Promise<void>>(Promise.resolve())
  const haveInitRef = useRef(false)
  const pausedAtRef = useRef<number | null>(null)
  const pausedTotalMsRef = useRef(0)

  /** Wall clock minus time spent paused, so the rolling window counts recorded time only. */
  const recordingNow = useCallback(() => {
    const now = performance.now()
    const pausedFor = pausedAtRef.current != null ? now - pausedAtRef.current : 0
    return now - pausedTotalMsRef.current - pausedFor
  }, [])

  const stopAllTracks = useCallback((s: MediaStream | null) => {
    s?.getTracks().forEach((t) => t.stop())
  }, [])

  const getMseLiveEdgeSec = useCallback(
    () => mseListRef.current[0]?.getLiveEdgeSec() ?? 0,
    [],
  )

  const getMseBufferedStartSec = useCallback(
    () => mseListRef.current[0]?.getBufferedStartSec() ?? 0,
    [],
  )

  const reportMseMinCurrentTime = useCallback((sec: number) => {
    if (!Number.isFinite(sec) || sec < 0) return
    minMsePlaybackTimeRef.current = sec
  }, [])

  const getGcNotBeforeSec = useCallback(() => {
    const m = minMsePlaybackTimeRef.current
    const head = mseListRef.current[0]
    if (!head) return 1e3
    if (!Number.isFinite(m) || m > 1e9) {
      return head.getLiveEdgeSec() + 1000
    }
    return Math.max(0, m - 0.25)
  }, [])

  const startMseGc = useCallback(() => {
    for (const p of mseListRef.current) {
      p.startGc(
        () => bufferDurationMinRef.current * 60,
        getGcNotBeforeSec,
      )
    }
  }, [getGcNotBeforeSec])

  const stopMseGc = useCallback(() => {
    for (const p of mseListRef.current) {
      p.stopGc()
    }
  }, [])

  const setRecordingPaused = useCallback(
    (paused: boolean) => {
      if (paused === isPausedRef.current) return
      const now = performance.now()
      if (paused) {
        pausedAtRef.current = now
      } else if (pausedAtRef.current != null) {
        pausedTotalMsRef.current += now - pausedAtRef.current
        pausedAtRef.current = null
      }
      isPausedRef.current = paused
      setIsPaused(paused)
      if (paused) stopMseGc()
      else startMseGc()
      const r = recorderRef.current
      if (!r) return
      if (typeof r.pause === 'function' && typeof r.resume === 'function') {
        if (paused) r.pause()
        else r.resume()
      } else if (import.meta.env.DEV) {
        console.warn('[useVideoBuffer] MediaRecorder pause/resume not available in this browser')
      }
    },
    [startMseGc, stopMseGc],
  )

  useEffect(() => {
    let cancelled = false
    haveInitRef.current = false
    setInitSegment(null)
    setIsInitializing(true)
    setMediaError(null)

    ;(async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: true,
        })
        if (cancelled) {
          stopAllTracks(s)
          return
        }
        streamRef.current = s
        setLocalStream(s)

        const mimeType = pickMimeType(s.getAudioTracks().length > 0)
        mimeTypeRef.current = mimeType
        setEffectiveMime(mimeType)

        if (!('MediaSource' in window)) {
          if (!cancelled) {
            setMediaError('This browser does not support Media Source Extensions (live preview needs MSE).')
            setMseVideoSrc([null, null, null, null])
            streamRef.current = null
            setLocalStream(null)
          }
          stopAllTracks(s)
          return
        }

        const mseT = mseTypeFromRecorderMime(mimeType)
        const msePipelines: MseWebmPipeline[] = Array.from(
          { length: MSE_SLOT_COUNT },
          () => new MseWebmPipeline({ codecMime: mseT }),
        )
        // `LiveAnalysisView` is not mounted while `isInitializing`; without `flushSync`, no &lt;video
        // src=blob:…&gt; exists and `sourceopen` never runs for any pipeline.
        flushSync(() => {
          mseListRef.current = msePipelines
          setMseVideoSrc(msePipelines.map((p) => p.url) as MseVideoSrcTuple)
          setIsInitializing(false)
        })
        // One frame so the browser can attach the MediaSource before we await `sourceopen`.
        await new Promise<void>((r) => requestAnimationFrame(() => r()))
        if (cancelled) {
          for (const p of msePipelines) p.destroy()
          mseListRef.current = []
          setMseVideoSrc([null, null, null, null])
          stopAllTracks(s)
          return
        }
        try {
          await Promise.all(msePipelines.map((p) => p.start()))
        } catch (e) {
          for (const p of msePipelines) p.destroy()
          mseListRef.current = []
          setMseVideoSrc([null, null, null, null])
          if (cancelled) {
            stopAllTracks(s)
            return
          }
          setMediaError(
            e instanceof Error ? e.message : 'Failed to start MediaSource for live buffer',
          )
          streamRef.current = null
          setLocalStream(null)
          stopAllTracks(s)
          return
        }

        if (cancelled) {
          for (const p of msePipelines) p.destroy()
          mseListRef.current = []
          setMseVideoSrc([null, null, null, null])
          stopAllTracks(s)
          return
        }
        minMsePlaybackTimeRef.current = Number.POSITIVE_INFINITY
        startMseGc()

        const r = new MediaRecorder(s, { mimeType, videoBitsPerSecond: 2_500_000 as number })
        recorderRef.current = r

        // Every fragment must be kept and processed in order: the WebM stream is one continuous file, and a
        // dropped fragment (e.g. one flushed right after pause) corrupts the Cluster it falls in.
        r.addEventListener('dataavailable', (e: BlobEvent) => {
          if (!e.data || e.data.size === 0) return
          const blob = e.data
          const now = recordingNow()
          fragmentQueueRef.current = fragmentQueueRef.current
            .then(async () => {
              const ab = await blob.arrayBuffer()
              if (cancelled) return
              const bytes = new Uint8Array(ab)
              const hasHeader = !haveInitRef.current && startsWithEbmlHeader(bytes)
              const cluster = findFirstCluster(bytes)
              if (hasHeader) {
                haveInitRef.current = true
                setInitSegment(cluster ? blob.slice(0, cluster.offset) : blob)
              }
              const ch: BufferChunk = {
                id: `${baseId}-${nextChunkId()}`,
                blob,
                tReceived: now,
                hasHeader,
                clusterOffset: cluster?.offset ?? -1,
                clusterTimeSec: cluster?.timeSec,
              }
              setChunks((prev) => trimToWindow([...prev, ch], now, maxBufferMsRef.current))
              for (const p of mseListRef.current) {
                p.appendArrayBufferCopy(ab)
              }
            })
            .catch((err) => {
              if (import.meta.env.DEV) console.error('[useVideoBuffer] fragment', err)
            })
        })

        r.addEventListener('error', (ev) => {
          if (import.meta.env.DEV) {
            console.error('[useVideoBuffer] MediaRecorder error', ev)
          }
        })

        r.start(CHUNK_TIMESLICE_MS)
        setIsRecording(r.state === 'recording')
        setIsPaused(false)
        isPausedRef.current = false
      } catch (e) {
        if (cancelled) return
        setMediaError(e instanceof Error ? e.message : 'Could not open camera or microphone')
      } finally {
        if (!cancelled) setIsInitializing(false)
      }
    })().catch(() => {
      setIsInitializing(false)
    })

    return () => {
      cancelled = true
      const r = recorderRef.current
      if (r && r.state !== 'inactive') {
        try {
          r.stop()
        } catch {
          // ignore
        }
      }
      recorderRef.current = null
      for (const p of mseListRef.current) {
        p.destroy()
      }
      mseListRef.current = []
      setMseVideoSrc([null, null, null, null])
      minMsePlaybackTimeRef.current = Number.POSITIVE_INFINITY
      stopAllTracks(streamRef.current)
      streamRef.current = null
      setLocalStream(null)
      setIsRecording(false)
    }
  }, [baseId, stopAllTracks, startMseGc, recordingNow])

  // When the user tightens the buffer window, evict (with revoke on optional chunk URLs).
  useEffect(() => {
    if (isPausedRef.current) return
    setChunks((prev) => trimToWindow(prev, recordingNow(), maxBufferMs))
  }, [maxBufferMs, recordingNow])

  const bufferDurationSecApprox = useMemo(
    () => approxBufferDurationSec(chunks.length),
    [chunks.length],
  )

  return {
    localStream,
    mediaError,
    isRecording,
    isPaused,
    setRecordingPaused,
    effectiveMime,
    mseVideoSrc,
    getMseLiveEdgeSec,
    getMseBufferedStartSec,
    reportMseMinCurrentTime,
    chunks,
    initSegment,
    bufferDurationSecApprox,
    isInitializing,
  }
}

export { buildConcatenatedBuffer } from '@/lib/buffer-blob'

/**
 * One object URL for a concatenation of the current `chunks` array. For **frozen** replay
 * data that does not change, this is ideal. Do **not** use for a growing live buffer — use
 * `useIntervalMergedBufferObjectUrl` so the `blob:` `src` is not replaced every timeslice.
 */
export function useMergedBufferObjectUrl(
  chunks: Readonly<BufferChunk[]>,
  recordedMime: string = 'video/webm',
) {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    const blob = buildConcatenatedBuffer([...chunks], recordedMime)
    if (blob.size === 0) {
      setUrl(null)
      return
    }
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => {
      URL.revokeObjectURL(u)
    }
  }, [chunks, recordedMime])

  return url
}

/**
 * Live “DVR” merge: the chunk list in `ref` is always up to date, but a new `URL.createObjectURL`
 * (and new `<video src>`) is created at most every `intervalMs`. Avoids 0.5s reset loops.
 */
export function useIntervalMergedBufferObjectUrl(
  chunks: Readonly<BufferChunk[]>,
  recordedMime: string = 'video/webm',
  intervalMs: number = LIVE_MERGED_REBUILD_MS,
) {
  const [url, setUrl] = useState<string | null>(null)
  const ref = useRef<Readonly<BufferChunk[]>>([])
  useLayoutEffect(() => {
    ref.current = chunks
  }, [chunks])
  const hasData = chunks.length > 0

  useEffect(() => {
    if (!hasData) {
      setUrl((p) => {
        if (p) URL.revokeObjectURL(p)
        return null
      })
      return
    }
    const build = () => {
      const list = ref.current
      const blob = buildConcatenatedBuffer([...list], recordedMime)
      if (blob.size === 0) return
      setUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return URL.createObjectURL(blob)
      })
    }
    build()
    const t = window.setInterval(build, intervalMs)
    return () => {
      window.clearInterval(t)
      setUrl((p) => {
        if (p) URL.revokeObjectURL(p)
        return null
      })
    }
  }, [hasData, recordedMime, intervalMs])

  return url
}
