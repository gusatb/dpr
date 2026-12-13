import { describe, expect, it } from 'vitest'
import { findFirstCluster, startsWithEbmlHeader } from '@/lib/webm-cluster'
import { buildPlayableWebm } from '@/lib/buffer-blob'
import type { BufferChunk } from '@/hooks/types'

/** Cluster(unknown size) > Timecode(2 bytes, ms) */
function clusterBytes(ms: number): number[] {
  return [0x1f, 0x43, 0xb6, 0x75, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xe7, 0x82, ms >> 8, ms & 0xff]
}

describe('findFirstCluster', () => {
  it('finds a cluster and reads its timecode', () => {
    const bytes = new Uint8Array([0xa3, 0x00, 0x11, ...clusterBytes(61_500), 0xa3])
    expect(findFirstCluster(bytes)).toEqual({ offset: 3, timeSec: 61.5 })
  })

  it('rejects a cluster ID that is not followed by a Timecode', () => {
    const bytes = new Uint8Array([0x1f, 0x43, 0xb6, 0x75, 0x81, 0x00, 0x00, 0x00, 0x00, 0x00])
    expect(findFirstCluster(bytes)).toBeNull()
  })

  it('detects the EBML header', () => {
    expect(startsWithEbmlHeader(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01]))).toBe(true)
    expect(startsWithEbmlHeader(new Uint8Array([0x1f, 0x43, 0xb6, 0x75]))).toBe(false)
  })
})

async function bytesOf(b: Blob) {
  return Array.from(new Uint8Array(await b.arrayBuffer()))
}

describe('buildPlayableWebm', () => {
  const mk = (bytes: number[], extra: Partial<BufferChunk> = {}): BufferChunk => ({
    id: String(Math.random()),
    blob: new Blob([new Uint8Array(bytes)]),
    tReceived: 0,
    clusterOffset: -1,
    ...extra,
  })

  it('uses the chunks as-is while the header fragment is still present', async () => {
    const out = buildPlayableWebm([mk([1, 2], { hasHeader: true, clusterOffset: 1, clusterTimeSec: 0 }), mk([3])], null)
    expect(out?.startTimeSec).toBe(0)
    expect(await bytesOf(out!.blob)).toEqual([1, 2, 3])
  })

  it('prefixes the init segment and starts at the first cluster after the header is trimmed', async () => {
    const init = new Blob([new Uint8Array([9, 9])])
    const out = buildPlayableWebm(
      [mk([5, 5]), mk([6, 7, 8], { clusterOffset: 1, clusterTimeSec: 62 }), mk([4])],
      init,
    )
    expect(out?.startTimeSec).toBe(62)
    expect(out?.startIndex).toBe(1)
    expect(await bytesOf(out!.blob)).toEqual([9, 9, 7, 8, 4])
  })

  it('returns null when the header is gone and no init segment was saved', () => {
    expect(buildPlayableWebm([mk([6], { clusterOffset: 0, clusterTimeSec: 1 })], null)).toBeNull()
  })
})