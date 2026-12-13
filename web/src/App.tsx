import { useState } from 'react'
import { useVideoBuffer } from '@/hooks/useVideoBuffer'
import { useUiStore } from '@/store/uiStore'
import { TopBar } from '@/components/TopBar'
import { LiveAnalysisView } from '@/components/LiveAnalysisView'
import { ReplayExportView } from '@/components/ReplayExportView'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ShieldAlert, Loader2 } from 'lucide-react'
import type { BufferChunk } from '@/hooks/types'

const EMPTY_CHUNKS: BufferChunk[] = []

/**
 * Coordinates the two “modes”:
 * - **Live** — four `MediaSource` decoders; delay = per-cell `currentTime` at `liveEdge − D`. Chunks are still kept for export.
 * - **Replay** — recording paused first, then a chunk snapshot; MSE GC and rolling trim stay off until Live resumes.
 *   Live MSE `<video>` trees stay mounted (off-screen) in replay so MediaSource blob URLs stay valid.
 */
export default function App() {
  const buffer = useVideoBuffer()
  const appMode = useUiStore((s) => s.appMode)
  const setAppMode = useUiStore((s) => s.setAppMode)
  const [snap, setSnap] = useState<{ chunks: BufferChunk[]; init: Blob | null } | null>(null)
  const [replayKey, setReplayKey] = useState(0)

  const goLive = () => {
    setSnap(null)
    setAppMode('live')
    buffer.setRecordingPaused(false)
  }

  const goReplay = () => {
    buffer.setRecordingPaused(true)
    setSnap({ chunks: [...buffer.chunks], init: buffer.initSegment })
    setReplayKey((k) => k + 1)
    setAppMode('replay')
  }

  return (
    <div className="flex h-full min-h-svh flex-col text-zinc-200">
      <TopBar
        onRequestLive={goLive}
        onRequestReplay={goReplay}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-auto pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {buffer.isInitializing && (
          <div
            className="dpr-card mx-auto my-auto flex min-h-[12rem] w-[min(100%,22rem)] flex-col items-center justify-center gap-4 px-6 py-10"
            role="status"
            aria-live="polite"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 ring-1 ring-emerald-400/20">
              <Loader2 className="h-7 w-7 animate-spin text-emerald-400/90" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-zinc-100">Starting camera</p>
              <p className="mt-1 text-xs text-zinc-500">Microphone access is used for recording.</p>
            </div>
          </div>
        )}
        {buffer.mediaError && !buffer.isInitializing && (
          <div
            className="dpr-card mx-auto my-8 flex max-w-md flex-col items-center gap-4 p-8 text-center"
            role="alert"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 ring-1 ring-amber-400/25">
              <ShieldAlert className="h-7 w-7 text-amber-400/90" />
            </div>
            <div>
              <p className="text-sm font-medium text-zinc-100">Can’t access camera</p>
              <p className="mt-2 text-sm text-zinc-400">{buffer.mediaError}</p>
              <p className="mt-2 text-xs text-zinc-500">Use HTTPS or localhost and allow camera and microphone.</p>
            </div>
            <Button
              type="button"
              variant="outline"
              className="mt-1 border-white/10"
              onClick={() => {
                location.reload()
              }}
            >
              Retry
            </Button>
          </div>
        )}
        {!buffer.mediaError && !buffer.isInitializing && (
          <>
            <div
              className={cn(
                appMode === 'live' && 'min-h-0 flex-1',
                appMode === 'replay' &&
                  'pointer-events-none fixed left-0 top-0 -z-10 h-[2px] w-[2px] overflow-hidden opacity-[0.02]',
              )}
              aria-hidden={appMode === 'replay'}
            >
              <LiveAnalysisView
                mseVideoSrc={buffer.mseVideoSrc}
                localStream={buffer.localStream}
                getMseLiveEdgeSec={buffer.getMseLiveEdgeSec}
                getMseBufferedStartSec={buffer.getMseBufferedStartSec}
                reportMseMinCurrentTime={buffer.reportMseMinCurrentTime}
                muteAllAudio={appMode === 'replay'}
              />
            </div>
            {appMode === 'replay' && (
              <div className="flex min-h-0 flex-1 flex-col">
                <ReplayExportView
                  key={replayKey}
                  frozenChunks={snap?.chunks ?? EMPTY_CHUNKS}
                  initSegment={snap?.init ?? null}
                  sourceMime={buffer.effectiveMime}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
