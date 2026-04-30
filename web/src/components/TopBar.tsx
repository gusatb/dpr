import { type ElementType } from 'react'
import { useUiStore } from '@/store/uiStore'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { SettingsDialog } from '@/components/SettingsDialog'
import { PwaInstallButton } from '@/components/PwaInstallButton'
import { Activity, Film, Radio } from 'lucide-react'

function ModePill({
  active,
  onClick,
  label,
  shortLabel,
  icon: Icon,
}: {
  active: boolean
  onClick: () => void
  label: string
  shortLabel: string
  icon: ElementType
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      onClick={onClick}
      className={cn(
        'relative h-9 gap-2 rounded-lg px-3 text-xs font-medium text-zinc-400 transition-colors',
        active &&
          'bg-zinc-900/90 text-white shadow-sm ring-1 ring-white/10 before:absolute before:inset-x-2 before:-bottom-px before:h-px before:rounded-full before:bg-gradient-to-r before:from-transparent before:via-emerald-400/70 before:to-transparent',
      )}
      aria-current={active ? 'page' : undefined}
    >
      <Icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
      <span className="hidden sm:inline">{label}</span>
      <span className="sm:hidden">{shortLabel}</span>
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
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-zinc-950/75 pt-[max(0.75rem,env(safe-area-inset-top))] shadow-[0_1px_0_0_rgba(255,255,255,0.04)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1800px] flex-col gap-3 px-4 pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400/25 via-emerald-600/10 to-cyan-500/15 ring-1 ring-white/10"
            aria-hidden
          >
            <Radio className="h-5 w-5 text-emerald-300/90" strokeWidth={1.75} />
          </div>
          <div className="min-w-0 leading-tight">
            <h1 className="truncate font-semibold tracking-tight text-white">DPR</h1>
            <p className="truncate text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">
              Delayed Playback Recording
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end sm:gap-3">
          <nav
            className="flex items-center gap-1 rounded-xl border border-white/[0.06] bg-zinc-900/50 p-1 ring-1 ring-black/40"
            aria-label="App mode"
          >
            <ModePill
              label="Live"
              shortLabel="Live"
              icon={Activity}
              active={mode === 'live'}
              onClick={onRequestLive}
            />
            <ModePill
              label="Replay"
              shortLabel="Replay"
              icon={Film}
              active={mode === 'replay'}
              onClick={onRequestReplay}
            />
          </nav>
          <div className="flex items-center gap-1.5">
            <PwaInstallButton />
            <SettingsDialog />
          </div>
        </div>
      </div>
    </header>
  )
}
