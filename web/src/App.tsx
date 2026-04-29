import { useState } from 'react'
import { useVideoBuffer } from '@/hooks/useVideoBuffer'
import { useUiStore } from '@/store/uiStore'
import { TopBar } from '@/components/TopBar'
import { LiveAnalysisView } from '@/components/LiveAnalysisView'
import { ReplayExportView } from '@/components/ReplayExportView'
import { Button } from '@/components/ui/button'
import { ShieldAlert, Loader2 } from 'lucide-react'
import type { BufferChunk } from '@/hooks/types'

/**
 * Coordinates the two “modes”:
 * - **Live** — four `MediaSource` decoders; delay = per-cell `currentTime` at `liveEdge − D`. Chunks are still kept for export.
 * - **Replay** — `MediaRecorder` paused, chunks frozen; replay UI reads from a snapshot, not a growing list.
 */
export default function App() {
  const buffer = useVideoBuffer()
  const appMode = useUiStore((s) => s.appMode)
  const setAppMode = useUiStore((s) => s.setAppMode)
  const [snap, setSnap] = useState<BufferChunk[] | null>(null)
  const [replayKey, setReplayKey] = useState(0)

  const goLive = () => {
    setSnap(null)
    buffer.setRecordingPaused(false)
    setAppMode('live')
  }

  const goReplay = () => {
    setSnap([...buffer.chunks])
    buffer.setRecordingPaused(true)
    setReplayKey((k) => k + 1)
    setAppMode('replay')
  }

  return (
    <div className="flex h-full min-h-svh flex-col bg-zinc-950 text-zinc-200">
      <TopBar
        onRequestLive={goLive}
        onRequestReplay={goReplay}
      />
      <div className="min-h-0 flex-1 overflow-auto">
        {buffer.isInitializing && (
          <div className="flex h-48 items-center justify-center gap-2 text-sm text-zinc-500" role="status" aria-live="polite">
            <Loader2 className="h-4 w-4 animate-spin" />
            Starting camera…
          </div>
        )}
        {buffer.mediaError && !buffer.isInitializing && (
          <div
            className="mx-auto flex max-w-md flex-col items-center gap-3 p-6 text-center"
            role="alert"
          >
            <ShieldAlert className="h-8 w-8 text-amber-500/80" />
            <p className="text-sm text-zinc-300">Device access: {buffer.mediaError}</p>
            <p className="text-xs text-zinc-500">This app needs camera and mic over HTTPS (or localhost).</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                location.reload()
              }}
            >
              Retry
            </Button>
          </div>
        )}
        {!buffer.mediaError && !buffer.isInitializing && appMode === 'live' && (
          <LiveAnalysisView
            mseVideoSrc={buffer.mseVideoSrc}
            getMseLiveEdgeSec={buffer.getMseLiveEdgeSec}
            getMseBufferedStartSec={buffer.getMseBufferedStartSec}
            reportMseMinCurrentTime={buffer.reportMseMinCurrentTime}
          />
        )}
        {!buffer.mediaError && !buffer.isInitializing && appMode === 'replay' && (
          <ReplayExportView
            key={replayKey}
            frozenChunks={snap ?? []}
            sourceMime={buffer.effectiveMime}
          />
        )}
      </div>
    </div>
  )
}
