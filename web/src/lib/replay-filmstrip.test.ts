import { describe, expect, it } from 'vitest'
import { filmstripTilesForView, pickFilmstripFrame } from '@/lib/replay-filmstrip'

describe('pickFilmstripFrame', () => {
  const frames = ['a', 'b', 'c', 'd']

  it('extrapolates before the first sample', () => {
    expect(pickFilmstripFrame(0, 10, frames)).toBe('a')
  })

  it('extrapolates after the last sample', () => {
    expect(pickFilmstripFrame(10, 10, frames)).toBe('d')
  })
})

describe('filmstripTilesForView', () => {
  const frames = ['a', 'b', 'c']

  it('covers the full zoomed window with tiles', () => {
    const tiles = filmstripTilesForView(8, 12, 20, frames, 5)
    expect(tiles.length).toBe(5)
    const width = tiles.reduce((s, t) => s + t.widthPct, 0)
    expect(width).toBeCloseTo(100, 5)
    expect(tiles.every((t) => t.src)).toBe(true)
  })
})