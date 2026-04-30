import * as Dialog from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { BUFFER_DURATION_OPTIONS, useSettingsStore, type BufferDurationOption } from '@/store/settingsStore'
import { Settings2 } from 'lucide-react'

export function SettingsDialog() {
  const m = useSettingsStore((s) => s.bufferDurationMinutes)
  const set = useSettingsStore((s) => s.setBufferDurationMinutes)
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
                  onClick={() => set(opt as BufferDurationOption)}
                  aria-pressed={opt === m}
                >
                  {opt} min
                </Button>
              ))}
            </div>
          </div>
          <p className="text-xs leading-relaxed text-zinc-500">
            Longer windows keep more history and use more RAM. Pick what fits your session.
          </p>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  )
}
