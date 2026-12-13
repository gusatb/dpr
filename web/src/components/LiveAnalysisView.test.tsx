import { describe, expect, it, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { LiveAnalysisView } from '@/components/LiveAnalysisView'
import { useUiStore } from '@/store/uiStore'

describe('LiveAnalysisView layout', () => {
  beforeEach(() => {
    useUiStore.setState({ liveLayout: '1x2', appMode: 'live' })
  })

  it('toggles between 1×2 and 2×2 via the segmented control', () => {
    const { container } = render(
      <LiveAnalysisView
        mseVideoSrc={[null, null, null, null]}
        localStream={null}
        getMseLiveEdgeSec={() => 0}
        getMseBufferedStartSec={() => 0}
        reportMseMinCurrentTime={() => {}}
        bufferDurationSecApprox={120}
      />,
    )
    expect(screen.getByLabelText('Layout')).toBeInTheDocument()
    const oneByOne = screen.getByRole('button', { name: /1×1/i })
    const twoByTwo = screen.getByRole('button', { name: /2×2/i })
    const oneByTwo = screen.getByRole('button', { name: /1×2/i })
    expect(useUiStore.getState().liveLayout).toBe('1x2')
    // Four MSE &lt;video&gt; (two off-screen) so every MediaSource keeps a consumer
    expect(container.querySelectorAll('video').length).toBe(4)
    fireEvent.click(twoByTwo)
    expect(useUiStore.getState().liveLayout).toBe('2x2')
    expect(container.querySelectorAll('video').length).toBe(4)
    fireEvent.click(oneByTwo)
    expect(useUiStore.getState().liveLayout).toBe('1x2')
    fireEvent.click(oneByOne)
    expect(useUiStore.getState().liveLayout).toBe('1x1')
    expect(container.querySelectorAll('video').length).toBe(4)
  })
})
