import { describe, expect, it } from 'vitest'
import { isCellVisibleInLayout, visibleCellCount } from '@/lib/live-layout'

describe('live layout visibility', () => {
  it('shows one cell in 1×1', () => {
    expect(visibleCellCount('1x1')).toBe(1)
    expect(isCellVisibleInLayout(0, '1x1')).toBe(true)
    expect(isCellVisibleInLayout(1, '1x1')).toBe(false)
  })
})