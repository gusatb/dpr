import * as React from 'react'
import { useEffect, useRef, type RefObject } from 'react'
import { cn } from '@/lib/utils'

/**
 * A `<video>` wrapper that is ready for either a live `MediaStream`, a blob: URL from the buffer, or
 * a static file URL. Only one of `src` or `stream` should be provided for a given state.
 */
export function VideoSurface({
  stream,
  src,
  className,
  autoPlay = true,
  controls = false,
  muted = false,
  onVideoEl,
  playsInline = true,
  videoRef: externalRef,
  ...rest
}: {
  stream?: MediaStream | null
  src?: string | null
  className?: string
  autoPlay?: boolean
  controls?: boolean
  muted?: boolean
  onVideoEl?: (el: HTMLVideoElement | null) => void
  playsInline?: boolean
  videoRef?: RefObject<HTMLVideoElement | null>
} & Omit<React.ComponentProps<'video'>, 'src'>) {
  const internal = useRef<HTMLVideoElement | null>(null)
  const vRef = externalRef ?? internal

  useEffect(() => {
    onVideoEl?.(vRef.current)
    return () => onVideoEl?.(null)
  }, [onVideoEl, vRef])

  useEffect(() => {
    const v = vRef.current
    if (!v) return
    if (src) {
      v.srcObject = null
      if (v.src !== src) v.src = src
    } else if (stream) {
      v.removeAttribute('src')
      v.srcObject = stream
    } else {
      v.removeAttribute('src')
      v.srcObject = null
    }
  }, [src, stream, vRef])

  return (
    <video
      ref={vRef as React.RefObject<HTMLVideoElement | null>}
      className={cn('h-full w-full object-contain bg-black', className)}
      autoPlay={autoPlay}
      playsInline={playsInline}
      controls={controls}
      muted={muted}
      {...rest}
    />
  )
}
