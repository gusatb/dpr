import { describe, expect, it } from 'vitest'
import {
  timeToTimelinePercent,
  timelinePercentToTime,
  zoomedTimelineWindow,
} from '@/lib/replay-timeline-view'

describe('zoomedTimelineWindow', () => {
  it('expands the view so a short trim range is readable', () => {
    const { viewStart, viewEnd } = zoomedTimelineWindow(60, 10, 14)
    expect(viewEnd - viewStart).toBeGreaterThan(4)
    expect(viewStart).toBeLessThan(10)
    expect(viewEnd).toBeGreaterThan(14)
  })

  it('shows the full buffer when the range is nearly entire', () => {
    const w = zoomedTimelineWindow(30, 0.5, 29)
    expect(w.viewStart).toBe(0)
    expect(w.viewEnd).toBe(30)
  })
})

describe('time mapping', () => {
  it('maps between time and percent within the view', () => {
    const viewStart = 5
    const viewEnd = 15
    expect(timeToTimelinePercent(10, viewStart, viewEnd)).toBe(50)
    expect(timelinePercentToTime(50, viewStart, viewEnd)).toBe(10)
  })
})