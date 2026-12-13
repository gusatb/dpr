import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const MIN_BUFFER_DURATION_MINUTES = 1
export const MAX_BUFFER_DURATION_MINUTES = 15

/** User-selectable recording window length in minutes (default 5). */
export type BufferDurationOption = number

const BUFFER_OPTIONS: Readonly<number[]> = [1, 5, 10, 15] as const

export const BUFFER_DURATION_OPTIONS: Readonly<number[]> = BUFFER_OPTIONS

export function clampBufferDurationMinutes(m: number): number {
  if (!Number.isFinite(m)) return 5
  return Math.min(
    MAX_BUFFER_DURATION_MINUTES,
    Math.max(MIN_BUFFER_DURATION_MINUTES, Math.round(m)),
  )
}

type SettingsState = {
  bufferDurationMinutes: number
  setBufferDurationMinutes: (m: number) => void
}

/**
 * Global preferences. `bufferDurationMinutes` drives the rolling window in useVideoBuffer.
 */
export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      bufferDurationMinutes: 5,
      setBufferDurationMinutes: (m) => set({ bufferDurationMinutes: clampBufferDurationMinutes(m) }),
    }),
    { name: 'motion-delay-pro-settings' },
  ),
)
