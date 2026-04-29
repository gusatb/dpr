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
