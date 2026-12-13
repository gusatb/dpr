import { create } from 'zustand'

export type AppMode = 'live' | 'replay'
export type LiveLayout = '1x1' | '1x2' | '2x2'

const DEFAULT_DELAYS: [number, number, number, number] = [0, 0, 0, 0]

type UiState = {
  appMode: AppMode
  liveLayout: LiveLayout
  /** Per-cell delay in seconds (capped by live buffer length at set time). */
  cellDelaysSec: [number, number, number, number]
  setAppMode: (m: AppMode) => void
  setLiveLayout: (l: LiveLayout) => void
  setCellDelay: (index: 0 | 1 | 2 | 3, sec: number, maxDelaySec: number) => void
}

export const useUiStore = create<UiState>()((set) => ({
  appMode: 'live',
  liveLayout: '1x2',
  cellDelaysSec: DEFAULT_DELAYS,
  setAppMode: (m) => set({ appMode: m }),
  setLiveLayout: (l) => set({ liveLayout: l }),
  setCellDelay: (index, sec, maxDelaySec) =>
    set((s) => {
      const c = [...s.cellDelaysSec] as [number, number, number, number]
      const step = 0.5
      const cap = Math.max(0, Number.isFinite(maxDelaySec) ? maxDelaySec : 0)
      const snapped = Math.min(cap, Math.max(0, Math.round(sec / step) * step))
      c[index] = snapped
      return { cellDelaysSec: c }
    }),
}))
