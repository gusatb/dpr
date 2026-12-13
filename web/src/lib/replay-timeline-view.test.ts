import { describe, expect, it } from 'vitest'
import {
  activeTimelineView,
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

describe('activeTimelineView', () => {
  it('keeps the anchor zoom while trimming inward', () => {
    const anchored = zoomedTimelineWindow(60, 10, 14)
    const live = activeTimelineView(60, 10, 14, 11, 13, true)
    expect(live.viewStart).toBe(anchored.viewStart)
    expect(live.viewEnd).toBe(anchored.viewEnd)
  })

  it('expands when the selection grows past the anchor view', () => {
    const live = activeTimelineView(60, 10, 14, 6, 14, true)
    expect(live.viewStart).toBeLessThan(10)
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