/* Thumbnail extraction is an async side effect that reports progress through state. */
/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useRef, useState } from 'react'
import { waitForSeek } from '@/lib/media-timeline'

const THUMB_COUNT = 18
const THUMB_W = 160
const THUMB_H = 90

/**
 * Captures evenly spaced JPEG thumbnails from a blob URL for the replay filmstrip.
 * `duration` is relative to `mediaStartSec` (the first frame's media time).
 */
export function useReplayFilmstrip(url: string | null, duration: number, mediaStartSec = 0) {
  const [frames, setFrames] = useState<string[] | null>(null)
  const [loading, setLoading] = useState(false)
  const genRef = useRef(0)

  useEffect(() => {
    if (!url || !Number.isFinite(duration) || duration <= 0) {
      setFrames(null)
      setLoading(false)
      return
    }

    const gen = ++genRef.current
    setLoading(true)
    setFrames(null)

    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.src = url

    const canvas = document.createElement('canvas')
    canvas.width = THUMB_W
    canvas.height = THUMB_H
    const ctx = canvas.getContext('2d')

    let cancelled = false
    const stale = () => cancelled || gen !== genRef.current

    ;(async () => {
      try {
        await new Promise<void>((resolve, reject) => {
          video.addEventListener('loadeddata', () => resolve(), { once: true })
          video.addEventListener('error', () => reject(new Error('filmstrip load')), { once: true })
        })
        if (stale() || !ctx) return

        const out: string[] = []
        for (let i = 0; i < THUMB_COUNT; i += 1) {
          if (stale()) return
          const t =
            THUMB_COUNT <= 1
              ? duration / 2
              : Math.min(duration - 0.05, Math.max(0.05, (duration * i) / (THUMB_COUNT - 1)))
          video.currentTime = mediaStartSec + t
          await waitForSeek(video)
          if (stale()) return
          ctx.drawImage(video, 0, 0, THUMB_W, THUMB_H)
          out.push(canvas.toDataURL('image/jpeg', 0.55))
        }
        if (!stale()) setFrames(out)
      } catch {
        if (!stale()) setFrames(null)
      } finally {
        if (!stale()) setLoading(false)
        video.removeAttribute('src')
        video.load()
      }
    })()

    return () => {
      cancelled = true
      video.removeAttribute('src')
      video.load()
    }
  }, [url, duration, mediaStartSec])

  return { frames, loading, thumbCount: THUMB_COUNT }
}