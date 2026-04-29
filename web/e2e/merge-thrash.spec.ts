import { test, expect, type Page } from '@playwright/test'

const injectE2EHelpers = (page: Page) =>
  page.addInitScript(() => {
    let createCount = 0
    const origCreate = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (blob) => {
      createCount += 1
      ;(window as { __e2eBlobCreateCount: number }).__e2eBlobCreateCount = createCount
      return origCreate(blob as never)
    }

    // eslint-disable-next-line @typescript-eslint/ban-types -- in-page: Playwright in-page script
    ;(navigator.mediaDevices as { getUserMedia: typeof navigator.mediaDevices.getUserMedia }).getUserMedia = async (constraints) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/consistent-type-assertions, @typescript-eslint/consistent-type-imports
      const c = constraints as { audio?: boolean; video?: boolean } | any
      const withAudio = c == null || c === true || c?.audio
      const canvas = document.createElement('canvas')
      canvas.width = 1280
      canvas.height = 720
      const ctx = canvas.getContext('2d')
      if (ctx) {
        let n = 0
        setInterval(() => {
          n += 1
          ctx.fillStyle = n % 2 ? '#0f2' : '#022'
          ctx.fillRect(0, 0, 1280, 720)
        }, 200)
      }
      const vStream = canvas.captureStream(20)
      if (withAudio) {
        const Ctx = window.AudioContext || (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (Ctx) {
          const ac = new Ctx()
          const dest = ac.createMediaStreamDestination()
          const osc = ac.createOscillator()
          const g = ac.createGain()
          g.gain.value = 0.0001
          osc.connect(g)
          g.connect(dest)
          osc.start()
          return new MediaStream([...vStream.getVideoTracks(), ...dest.stream.getAudioTracks()])
        }
      }
      return vStream
    }
  })

test.describe('Live buffer (fake camera)', () => {
  test.beforeEach(async ({ page }) => {
    await injectE2EHelpers(page)
  })

  test('createObjectURL count stays low (MSE, not one blob per 500ms chunk)', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('live-grid-video-0')).toBeVisible({ timeout: 25_000 })
    await page.waitForTimeout(3_200)
    const n: number = await page.evaluate(
      () => (window as { __e2eBlobCreateCount?: number }).__e2eBlobCreateCount ?? 0,
    )
    expect(
      n,
      `__e2eBlobCreateCount=${n}: thrash ≈1 per 500ms (~6+ in 3s); throttling should stay much lower`,
    ).toBeLessThan(18)
  })
})
