import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** User-selectable recording window length (default 5 minutes per spec) */
export type BufferDurationOption = 1 | 5 | 10 | 15

const BUFFER_OPTIONS: Readonly<BufferDurationOption[]> = [1, 5, 10, 15] as const

export const BUFFER_DURATION_OPTIONS: Readonly<BufferDurationOption[]> = BUFFER_OPTIONS

type SettingsState = {
  bufferDurationMinutes: BufferDurationOption
  setBufferDurationMinutes: (m: BufferDurationOption) => void
}

/**
 * Global preferences. `bufferDurationMinutes` drives the rolling window in useVideoBuffer.
 */
export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      bufferDurationMinutes: 5,
      setBufferDurationMinutes: (m) => set({ bufferDurationMinutes: m }),
    }),
    { name: 'motion-delay-pro-settings' },
  ),
)
