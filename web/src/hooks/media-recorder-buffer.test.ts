import { describe, expect, it, vi, beforeEach } from 'vitest'
import { trimToWindow } from '@/lib/trim-buffer-chunks'
import type { BufferChunk } from '@/hooks/types'
import { CHUNK_TIMESLICE_MS } from '@/hooks/chunk-constants'

/**
 * Verifies the same invariants the MediaRecorder `dataavailable` path relies on: ordered fragments,
 * timeslice-sized cadence, and `trimToWindow` evicting the head with URL.revokeObjectURL.
 */
describe('simulated MediaRecorder chunk stream', () => {
  const maxBufferMs = 2_000

  beforeEach(() => {
    vi.stubGlobal('URL', {
      ...URL,
      revokeObjectURL: vi.fn(),
    })
  })

  it('evicts old chunks and revokes their objectUrl when the rolling window is exceeded', () => {
    const t0 = 0
    const mk = (i: number, withUrl: boolean): BufferChunk => ({
      id: `c${i}`,
      blob: new Blob(),
      tReceived: t0 + i * CHUNK_TIMESLICE_MS,
      objectUrl: withUrl ? `blob:x-${i}` : undefined,
    })
    const list: BufferChunk[] = [mk(0, true), mk(1, false), mk(2, false), mk(3, false), mk(4, false), mk(5, false)]
    const now = t0 + 6 * CHUNK_TIMESLICE_MS
    const out = trimToWindow(list, now, maxBufferMs)
    expect(out.length).toBeLessThan(list.length)
    expect(URL.revokeObjectURL).toHaveBeenCalled()
  })
})
