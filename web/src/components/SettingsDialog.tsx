import * as Dialog from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { BUFFER_DURATION_OPTIONS, useSettingsStore, type BufferDurationOption } from '@/store/settingsStore'

export function SettingsDialog() {
  const m = useSettingsStore((s) => s.bufferDurationMinutes)
  const set = useSettingsStore((s) => s.setBufferDurationMinutes)
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button type="button" variant="ghost" className="text-sm text-zinc-400" size="sm">
          Settings
        </Button>
      </Dialog.Trigger>
      <Dialog.Content title="Settings" description="Rolling buffer window. Older fragments are discarded with URLs revoked.">
        <div className="mt-3 space-y-2">
          <Label htmlFor="buf-min">Buffer duration (minutes)</Label>
          <div className="flex flex-wrap gap-2">
            {BUFFER_DURATION_OPTIONS.map((opt) => (
              <Button
                key={opt}
                type="button"
                size="sm"
                variant={opt === m ? 'default' : 'outline'}
                onClick={() => set(opt as BufferDurationOption)}
                aria-pressed={opt === m}
              >
                {opt} min
              </Button>
            ))}
          </div>
          <p className="text-xs text-zinc-500">Longer windows use more memory; 5 minutes is a balanced default for analysis.</p>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  )
}
