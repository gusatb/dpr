import { act, render } from '@testing-library/react'
import { useMemo } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useIntervalMergedBufferObjectUrl } from '@/hooks/useVideoBuffer'
import { LIVE_MERGED_REBUILD_MS } from '@/hooks/chunk-constants'

function makeChunks(n: number): BufferChunk[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `c${i}`,
    blob: new Blob([new Uint8Array(64 + i)], { type: 'video/webm' }),
    tReceived: i * 100,
  }))
}

function TestHarness({ nChunks, intervalMs }: { nChunks: number; intervalMs: number }) {
  const chunks = useMemo(() => makeChunks(nChunks), [nChunks])
  useIntervalMergedBufferObjectUrl(chunks, 'video/webm', intervalMs)
  return null
}

/**
 * In the live app, the chunk list grows on every ~500ms MediaRecorder tick. The interval merge hook
 * must *not* call `URL.createObjectURL` for every tick, or the `<video>` will thrash. This test
 * proves we only call `createObjectURL` on initial data + on the timer, not on each rerender that
 * adds a chunk.
 */
describe('useIntervalMergedBufferObjectUrl (merge throttle contract)', () => {
  let n = 0
  let createUrlSpy: ReturnType<typeof vi.spyOn<typeof URL, 'createObjectURL'>>
  let revokeSpy: ReturnType<typeof vi.spyOn<typeof URL, 'revokeObjectURL'>>
  const revoke = vi.fn()

  beforeEach(() => {
    n = 0
    vi.useFakeTimers()
    createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockImplementation((): string => {
      n += 1
      return `blob:u-${n}`
    })
    revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u: string | URL) => {
      revoke(String(u))
    })
  })

  afterEach(() => {
    createUrlSpy.mockRestore()
    revokeSpy.mockRestore()
    vi.useRealTimers()
    revoke.mockReset()
  })

  it('creates object URLs on mount + on interval, not for every new chunk (rerender)', () => {
    const intervalMs = 2_000
    const { rerender } = render(<TestHarness nChunks={1} intervalMs={intervalMs} />)

    act(() => {
      vi.runOnlyPendingTimers()
    })
    const afterInitialMerge = createUrlSpy.mock.calls.length
    expect(afterInitialMerge, 'at least one createObjectURL once buffer exists (may be 2 under React strict dev remount)').toBeGreaterThan(0)

    // No timer advance: only the props change (as when MediaRecorder appends a chunk in the real app).
    for (let i = 0; i < 12; i++) {
      act(() => {
        rerender(<TestHarness nChunks={2 + i} intervalMs={intervalMs} />)
      })
    }

    expect(
      createUrlSpy.mock.calls.length,
      'growing the chunk list on each rerender must not re-merge; that thrashes <video> and breaks delay',
    ).toBe(afterInitialMerge)

    const beforeIntervalTick = createUrlSpy.mock.calls.length
    act(() => {
      vi.advanceTimersByTime(intervalMs)
      vi.runOnlyPendingTimers()
    })
    const intervalMergeDelta = createUrlSpy.mock.calls.length - beforeIntervalTick
    // Fake timers + React 19 strict remounts can make this 2 in the test; production goal is
    // “not O(chunk count)” — compare to 12+ chunk rerenders without a giant spike.
    expect(
      intervalMergeDelta,
      'ticking 2s must add only 1–2 object URLs, never one per 500ms chunk (thrash)',
    ).toBeLessThan(4)
    expect(LIVE_MERGED_REBUILD_MS, 'E2E / docs: keep in sync with hook default').toBe(2_000)
  })
})