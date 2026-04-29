import type { BufferChunk } from '@/hooks/types'

/**
 * Drops head entries outside the wall-clock window, revoking any per-chunk `objectUrl` on eviction.
 * Used by the rolling buffer hook; kept in a pure module for unit tests and reuse.
 */
export function trimToWindow(
  list: Readonly<BufferChunk[]>,
  now: number,
  maxBufferMs: number,
): BufferChunk[] {
  const out: BufferChunk[] = []
  for (const ch of list) {
    if (now - ch.tReceived <= maxBufferMs) {
      out.push(ch)
    } else if (ch.objectUrl) {
      URL.revokeObjectURL(ch.objectUrl)
    }
  }
  return out
}
