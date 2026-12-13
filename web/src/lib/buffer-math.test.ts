import { describe, expect, it } from 'vitest'
import {
  dvrOffsetFromUiDelay,
  mseSeekTimeFromDelay,
  seekTimeForDelay,
  timeRangeToChunkIndexRange,
} from '@/lib/buffer-math'
import { CHUNK_TIMESLICE_SEC } from '@/hooks/chunk-constants'

describe('timeRangeToChunkIndexRange', () => {
  it('maps a time window to inclusive chunk indices with 0.5s slices', () => {
    const n = 100
    const r = timeRangeToChunkIndexRange(2, 5, CHUNK_TIMESLICE_SEC, n)
    expect(r.start).toBe(4)
    expect(r.end).toBe(9)
  })

  it('returns empty range when end is before start', () => {
    const r = timeRangeToChunkIndexRange(5, 2, CHUNK_TIMESLICE_SEC, 10)
    expect(r.end).toBeLessThan(r.start)
  })

  it('clamps to available chunks', () => {
    const r = timeRangeToChunkIndexRange(0, 999, CHUNK_TIMESLICE_SEC, 3)
    expect(r.start).toBe(0)
    expect(r.end).toBe(2)
  })
})

describe('seekTimeForDelay', () => {
  it('seeks to live edge minus delay', () => {
    expect(seekTimeForDelay(2, 10)).toBeCloseTo(8, 4)
  })

  it('clamps to zero for long delays', () => {
    expect(seekTimeForDelay(20, 10)).toBe(0)
  })

  // Regression: HTMLVideoElement#duration is sometimes Infinity before/during load; `currentTime` must be finite.
  it('returns only finite values so callers never set currentTime to non-finite', () => {
    expect(seekTimeForDelay(0, Number.POSITIVE_INFINITY)).toBe(0)
    expect(seekTimeForDelay(0, Number.NaN)).toBe(0)
    expect(seekTimeForDelay(Number.NaN, 10)).toBe(0)
  })
})

describe('dvrOffsetFromUiDelay', () => {
  it('maps UI delay to MSE offset behind live edge', () => {
    expect(dvrOffsetFromUiDelay(0)).toBe(0)
    expect(dvrOffsetFromUiDelay(0.5)).toBe(0)
    expect(dvrOffsetFromUiDelay(2)).toBeCloseTo(1.5, 4)
    expect(dvrOffsetFromUiDelay(3)).toBeCloseTo(2.5, 4)
  })
})

describe('mseSeekTimeFromDelay', () => {
  it('maps live edge minus delay within the buffer window', () => {
    expect(mseSeekTimeFromDelay(100, 5, 0)).toBeCloseTo(95, 2)
  })

  it('does not go before bufferStart', () => {
    expect(mseSeekTimeFromDelay(20, 15, 8)).toBe(8)
  })

  it('holds the oldest frame when delay exceeds buffered span', () => {
    expect(mseSeekTimeFromDelay(12, 50, 9)).toBe(9)
  })
})
