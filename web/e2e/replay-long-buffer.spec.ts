import { test, expect, type Page } from '@playwright/test'

/**
 * Regression: MediaRecorder writes the WebM header only into its first fragment. Once a session outlives
 * the rolling window that fragment is trimmed, and replay used to get an undecodable blob (black video,
 * empty timeline). Records past a 1-minute window, then checks Replay → Live → Replay.
 */
const installFakeCamera = (page: Page) =>
  page.addInitScript(() => {
    localStorage.setItem(
      'motion-delay-pro-settings',
      JSON.stringify({ state: { bufferDurationMinutes: 1 }, version: 0 }),
    )
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas')
      canvas.width = 320
      canvas.height = 180
      const ctx = canvas.getContext('2d')!
      const t0 = performance.now()
      const draw = () => {
        const s = (performance.now() - t0) / 1000
        ctx.fillStyle = '#0a0'
        ctx.fillRect(0, 0, 320, 180)
        ctx.fillStyle = '#fff'
        ctx.fillRect((s * 40) % 300, 70, 20, 40)
        requestAnimationFrame(draw)
      }
      draw()
      return canvas.captureStream(30)
    }
  })

async function expectReplayWorks(page: Page) {
  await expect(page.getByText('Loop range')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Could not read the recorded video.')).toHaveCount(0)

  const info = await page.evaluate(() => {
    const v = document.querySelector('[data-testid="replay-video"]') as HTMLVideoElement
    return { w: v.videoWidth, duration: v.duration, ready: v.readyState }
  })
  expect(info.w, 'replay video decoded a frame').toBeGreaterThan(0)
  expect(Number.isFinite(info.duration)).toBe(true)

  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const v = document.querySelector('[data-testid="replay-video"]') as HTMLVideoElement
          if (v.videoWidth < 4) return 0
          const c = document.createElement('canvas')
          c.width = v.videoWidth
          c.height = v.videoHeight
          const ctx = c.getContext('2d')!
          ctx.drawImage(v, 0, 0)
          const d = ctx.getImageData(4, 4, 1, 1).data
          return d[1]!
        }),
      { message: 'replay frame shows the green fake camera, not black', timeout: 15_000 },
    )
    .toBeGreaterThan(100)

  await expect
    .poll(() => page.locator('[aria-label="Replay timeline"] img').count(), {
      message: 'filmstrip thumbnails render',
      timeout: 30_000,
    })
    .toBeGreaterThan(0)

  const range = await page.getByText(/playhead/).textContent()
  const m = range?.match(/– ([\d.]+)s/)
  const len = Number(m?.[1])
  expect(len, 'replay covers roughly the 1-minute window').toBeGreaterThan(45)
  expect(len).toBeLessThan(75)
}

test('replay still decodes after the rolling buffer trims the WebM header', async ({ page }) => {
  test.setTimeout(240_000)
  const pageErrors: string[] = []
  page.on('pageerror', (e) => pageErrors.push(e.message))
  await installFakeCamera(page)
  await page.goto('/')
  await expect(page.getByTestId('live-grid-video-0')).toBeVisible({ timeout: 45_000 })

  await page.waitForTimeout(80_000)

  await page.getByRole('button', { name: 'Replay' }).click()
  await expectReplayWorks(page)

  await page.getByRole('button', { name: 'Live' }).click()
  await expect(page.getByTestId('live-grid-video-0')).toBeVisible()
  await page.waitForTimeout(8_000)
  await page.getByRole('button', { name: 'Replay' }).click()
  await expectReplayWorks(page)

  expect(pageErrors).toEqual([])
})