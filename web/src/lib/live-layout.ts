import type { LiveLayout } from '@/store/uiStore'

export function visibleCellCount(layout: LiveLayout): number {
  if (layout === '1x1') return 1
  if (layout === '1x2') return 2
  return 4
}

export function isCellVisibleInLayout(index: number, layout: LiveLayout): boolean {
  return index < visibleCellCount(layout)
}