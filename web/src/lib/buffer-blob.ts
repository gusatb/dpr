import type { BufferChunk } from '@/hooks/types'

/**
 * Contiguous WebM/Opus fragments from one MediaRecorder session are typically appendable
 *as one resource for MSE or `<video src>`; same MIME for all parts.
 */
export function buildConcatenatedBuffer(
  chunks: Readonly<BufferChunk[]>,
  mime: string = 'video/webm',
): Blob {
  if (chunks.length === 0) return new Blob()
  return new Blob(
    chunks.map((c) => c.blob),
    { type: mime },
  )
}

export type PlayableWebm = {
  blob: Blob
  /** Absolute timecode (s) of the first media in `blob`. */
  startTimeSec: number
  /** Index into the input list of the chunk the blob starts in. */
  startIndex: number
}

/**
 * Only the recorder's first fragment carries the WebM header, and the rolling trim eventually drops it.
 * When the list no longer starts with that fragment, prefix the saved init segment and begin at the
 * first whole Cluster so the result is decodable.
 */
export function buildPlayableWebm(
  chunks: Readonly<BufferChunk[]>,
  initSegment: Blob | null,
  mime: string = 'video/webm',
): PlayableWebm | null {
  if (chunks.length === 0) return null
  const head = chunks[0]!
  if (head.hasHeader) {
    return {
      blob: new Blob(chunks.map((c) => c.blob), { type: mime }),
      startTimeSec: head.clusterTimeSec ?? 0,
      startIndex: 0,
    }
  }
  if (!initSegment) return null
  const i = chunks.findIndex((c) => (c.clusterOffset ?? -1) >= 0)
  if (i < 0) return null
  const first = chunks[i]!
  return {
    blob: new Blob(
      [initSegment, first.blob.slice(first.clusterOffset), ...chunks.slice(i + 1).map((c) => c.blob)],
      { type: mime },
    ),
    startTimeSec: first.clusterTimeSec ?? 0,
    startIndex: i,
  }
}