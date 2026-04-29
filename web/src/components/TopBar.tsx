import { type ElementType } from 'react'
import { useUiStore } from '@/store/uiStore'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { SettingsDialog } from '@/components/SettingsDialog'
import { Activity, Film } from 'lucide-react'

function ModePill({ active, onClick, label, icon: Icon }: { active: boolean; onClick: () => void; label: string; icon: ElementType }) {
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      onClick={onClick}
      className={cn(
        'h-8 gap-1.5 text-xs text-zinc-500',
        active && 'bg-white/5 text-zinc-100',
      )}
      aria-current={active ? 'page' : undefined}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </Button>
  )
}

export function TopBar({
  onRequestReplay,
  onRequestLive,
}: {
  onRequestReplay: () => void
  onRequestLive: () => void
}) {
  const mode = useUiStore((s) => s.appMode)
  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-950/50 px-3 py-2 backdrop-blur">
      <div className="flex items-center gap-1">
        <div className="select-none pr-2 text-sm font-medium tracking-tight text-zinc-200">Motion Delay</div>
        <nav className="flex items-center gap-0.5 rounded-md border border-zinc-800/60 bg-zinc-900/30 p-0.5" aria-label="App mode">
          <ModePill
            label="Live Analysis"
            icon={Activity}
            active={mode === 'live'}
            onClick={onRequestLive}
          />
          <ModePill
            label="Replay & Export"
            icon={Film}
            active={mode === 'replay'}
            onClick={onRequestReplay}
          />
        </nav>
      </div>
      <SettingsDialog />
    </header>
  )
}

