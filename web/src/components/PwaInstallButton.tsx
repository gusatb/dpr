import { useCallback, useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/**
 * Shown when the browser fires `beforeinstallprompt` (Chromium). Safari uses “Share → Add to Home Screen”.
 */
export function PwaInstallButton() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const onBip = (e: Event) => {
      e.preventDefault()
      setDeferred(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', onBip)
    return () => window.removeEventListener('beforeinstallprompt', onBip)
  }, [])

  const onClick = useCallback(async () => {
    if (!deferred || busy) return
    setBusy(true)
    try {
      await deferred.prompt()
      await deferred.userChoice
    } catch {
      // user dismissed or prompt failed
    } finally {
      setDeferred(null)
      setBusy(false)
    }
  }, [busy, deferred])

  if (!deferred) return null

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="h-8 gap-1.5 border-emerald-500/25 bg-emerald-500/5 text-xs text-emerald-100/90 hover:border-emerald-400/40 hover:bg-emerald-500/10"
      onClick={onClick}
      disabled={busy}
    >
      <Download className="h-3.5 w-3.5" aria-hidden />
      Install app
    </Button>
  )
}
