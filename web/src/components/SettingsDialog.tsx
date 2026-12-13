import { useEffect, useState } from 'react'
import * as Dialog from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import {
  BUFFER_DURATION_OPTIONS,
  MAX_BUFFER_DURATION_MINUTES,
  MIN_BUFFER_DURATION_MINUTES,
  clampBufferDurationMinutes,
  useSettingsStore,
} from '@/store/settingsStore'
import { Settings2 } from 'lucide-react'

export function SettingsDialog() {
  const m = useSettingsStore((s) => s.bufferDurationMinutes)
  const set = useSettingsStore((s) => s.setBufferDurationMinutes)
  const [draft, setDraft] = useState(String(m))

  useEffect(() => {
    setDraft(String(m))
  }, [m])

  const commitDraft = () => {
    const n = Number(draft)
    set(Number.isFinite(n) ? n : m)
    setDraft(String(clampBufferDurationMinutes(Number.isFinite(n) ? n : m)))
  }

  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 rounded-xl text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
          aria-label="Settings"
        >
          <Settings2 className="h-4 w-4" />
        </Button>
      </Dialog.Trigger>
      <Dialog.Content
        title="Settings"
        description="Rolling buffer length. Older fragments are removed to limit memory use."
      >
        <div className="mt-4 space-y-4">
          <div role="group" aria-label="Buffer duration in minutes">
            <Label className="text-zinc-400">Buffer duration</Label>
            <div className="mt-2 flex flex-wrap gap-2">
              {BUFFER_DURATION_OPTIONS.map((opt) => (
                <Button
                  key={opt}
                  type="button"
                  size="sm"
                  variant={opt === m ? 'default' : 'outline'}
                  className={opt === m ? undefined : 'border-white/10'}
                  onClick={() => {
                    set(opt)
                    setDraft(String(opt))
                  }}
                  aria-pressed={opt === m}
                >
                  {opt} min
                </Button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Label className="sr-only" htmlFor="buffer-minutes-custom">
                Custom buffer minutes
              </Label>
              <input
                id="buffer-minutes-custom"
                type="number"
                className="dpr-input h-9 w-24 px-3 text-sm tabular-nums"
                min={MIN_BUFFER_DURATION_MINUTES}
                max={MAX_BUFFER_DURATION_MINUTES}
                step={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitDraft}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitDraft()
                }}
                aria-describedby="buffer-minutes-hint"
              />
              <span id="buffer-minutes-hint" className="text-xs text-zinc-500">
                minutes ({MIN_BUFFER_DURATION_MINUTES}–{MAX_BUFFER_DURATION_MINUTES} max)
              </span>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-zinc-500">
            Longer windows keep more history and use more RAM. Per-cell delay is capped by how much has actually been
            recorded, up to this setting.
          </p>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  )
}