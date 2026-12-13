import { useEffect, useRef, useState } from 'react'

const THUMB_COUNT = 18
const THUMB_W = 160
const THUMB_H = 90

function waitSeeked(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked)
      resolve()
    }
    video.addEventListener('seeked', onSeeked)
  })
}

/**
 * Captures evenly spaced JPEG thumbnails from a blob URL for the replay filmstrip.
 */
export function useReplayFilmstrip(url: string | null, duration: number) {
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

    ;(async () => {
      try {
        await new Promise<void>((resolve, reject) => {
          video.addEventListener('loadeddata', () => resolve(), { once: true })
          video.addEventListener('error', () => reject(new Error('filmstrip load')), { once: true })
        })
        if (cancelled || gen !== genRef.current || !ctx) return

        const saved = video.currentTime
        const out: string[] = []
        for (let i = 0; i < THUMB_COUNT; i += 1) {
          if (cancelled || gen !== genRef.current) return
          const t =
            THUMB_COUNT <= 1
              ? duration / 2
              : Math.min(duration - 0.05, Math.max(0.05, (duration * i) / (THUMB_COUNT - 1)))
          video.currentTime = t
          await waitSeeked(video)
          ctx.drawImage(video, 0, 0, THUMB_W, THUMB_H)
          out.push(canvas.toDataURL('image/jpeg', 0.55))
        }
        video.currentTime = saved
        if (!cancelled && gen === genRef.current) {
          setFrames(out)
        }
      } catch {
        if (!cancelled && gen === genRef.current) setFrames(null)
      } finally {
        if (!cancelled && gen === genRef.current) setLoading(false)
        video.removeAttribute('src')
        video.load()
      }
    })()

    return () => {
      cancelled = true
      video.removeAttribute('src')
      video.load()
    }
  }, [url, duration])

  return { frames, loading, thumbCount: THUMB_COUNT }
}