import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { trimToWindow } from '@/lib/trim-buffer-chunks'
import type { BufferChunk } from '@/hooks/types'

describe('trimToWindow (rolling buffer GC)', () => {
  const maxMs = 5000

  beforeEach(() => {
    vi.stubGlobal('URL', {
      ...URL,
      revokeObjectURL: vi.fn(),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('keeps only chunks within the wall-clock window', () => {
    const now = 20_000
    const list: BufferChunk[] = [
      { id: 'a', blob: new Blob(), tReceived: 5_000 },
      { id: 'b', blob: new Blob(), tReceived: 10_000 },
      { id: 'c', blob: new Blob(), tReceived: 19_000 },
    ]
    const out = trimToWindow(list, now, maxMs)
    // 20_000 - 5_000 = 15_000: keep tReceived >= 15_000 → only c
    expect(out.map((c) => c.id)).toEqual(['c'])
  })

  it('revokes objectUrl on evicted chunks', () => {
    const now = 20_000
    const u = 'blob:mock-old'
    const list: BufferChunk[] = [
      { id: 'a', blob: new Blob(), tReceived: 5_000, objectUrl: u },
    ]
    trimToWindow(list, now, maxMs)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(u)
  })
})
