import { create } from 'zustand'

export type AppMode = 'live' | 'replay'
export type LiveLayout = '1x2' | '2x2'

const DEFAULT_DELAYS: [number, number, number, number] = [0, 0, 0, 0]

type UiState = {
  appMode: AppMode
  liveLayout: LiveLayout
  /** Per-cell delay in seconds, 0–15 for four cells; only first two used in 1x2. */
  cellDelaysSec: [number, number, number, number]
  setAppMode: (m: AppMode) => void
  setLiveLayout: (l: LiveLayout) => void
  setCellDelay: (index: 0 | 1 | 2 | 3, sec: number) => void
}

export const useUiStore = create<UiState>()((set) => ({
  appMode: 'live',
  liveLayout: '1x2',
  cellDelaysSec: DEFAULT_DELAYS,
  setAppMode: (m) => set({ appMode: m }),
  setLiveLayout: (l) => set({ liveLayout: l }),
  setCellDelay: (index, sec) =>
    set((s) => {
      const c = [...s.cellDelaysSec] as [number, number, number, number]
      const step = 0.5
      const snapped = Math.min(15, Math.max(0, Math.round(sec / step) * step))
      c[index] = snapped
      return { cellDelaysSec: c }
    }),
}))
