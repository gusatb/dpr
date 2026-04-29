import { test, expect, type Page } from '@playwright/test'

/**
 * Bicolor fake camera: canvas + captureStream, no real hardware.
 * Catches: failed `blob:MediaSource` fetches, underfed pipelines, and grid video wiring. Pixel checks
 * are optional: headless Chromium may keep `videoWidth === 0` for MSE+VP8 from MediaRecorder.
 */
const installFakeGetUserMedia = (page: Page) =>
  page.addInitScript(() => {
    // eslint-disable-next-line @typescript-eslint/ban-types -- in-page: Playwright in-page script
    ;(navigator.mediaDevices as { getUserMedia: typeof navigator.mediaDevices.getUserMedia }).getUserMedia = async (constraints) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/consistent-type-assertions, @typescript-eslint/consistent-type-imports
      const c = constraints as { audio?: boolean; video?: boolean } | any
      const withAudio = c == null || c === true || c?.audio
      const canvas = document.createElement('canvas')
      canvas.width = 256
      canvas.height = 144
      const ctx = canvas.getContext('2d')
      if (ctx) {
        let n = 0
        setInterval(() => {
          n += 1
          ctx.fillStyle = n % 2 ? '#0f0' : '#200'
          ctx.fillRect(0, 0, 256, 144)
        }, 120)
        ctx.fillStyle = '#0f0'
        ctx.fillRect(0, 0, 256, 144)
      }
      const vStream = canvas.captureStream(30)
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

test.describe('Live MSE → grid videos (fake stream)', () => {
  test.beforeEach(async ({ page }) => {
    await installFakeGetUserMedia(page)
  })

  test('no requestfailed on MSE blob URLs, four &lt;video src=blob:…&gt; consumers for multiplexed MSE', async ({
    page,
  }) => {
    const failedBlobLoads: string[] = []
    page.on('requestfailed', (req) => {
      if (req.url().startsWith('blob:')) {
        failedBlobLoads.push(`${req.url()} ${req.failure()?.errorText ?? '?'}`)
      }
    })

    await page.goto('/')
    const v0 = page.getByTestId('live-grid-video-0')
    await expect(v0).toBeVisible({ timeout: 45_000 })
    // Give MediaRecorder a few appends; failure would be immediate for a broken pipeline.
    await page.waitForTimeout(2_000)

    expect(
      failedBlobLoads,
      'A broken blob: MSE or fetch on the MSE object URL can surface as requestfailed',
    ).toEqual([])

    const nVideosWithBlob = await page.evaluate(
      () =>
        document.querySelectorAll('video[src^="blob:"][data-mse-grid-slot]').length,
    )
    expect(
      nVideosWithBlob,
      'Four independent MediaSource pipelines — one &lt;video src=blob:…&gt; per slot',
    ).toBe(4)
  })

  test('when MSE decodes, first grid video can show the fake stream (green) — soft on headless', async ({
    page,
  }, testInfo) => {
    await page.goto('/')
    await expect(page.getByTestId('live-grid-video-0')).toBeVisible({ timeout: 45_000 })
    await page.waitForTimeout(2_500)

    const w = await page.evaluate(() => {
      const v = document.querySelector(
        '[data-testid="live-grid-video-0"]',
      ) as HTMLVideoElement | null
      return v?.videoWidth ?? 0
    })
    if (w < 1) {
      testInfo.annotations.push({
        type: 'skip',
        description:
          'Headless may keep videoWidth=0 for MSE+VP8 from MediaRecorder; use headed Chrome to assert pixels',
      })
      return
    }

    await expect
      .poll(
        async () => {
          return page.evaluate(() => {
            const v = document.querySelector(
              '[data-testid="live-grid-video-0"]',
            ) as HTMLVideoElement | null
            if (!v || v.videoWidth < 4 || v.videoHeight < 4) return 0
            const c = document.createElement('canvas')
            c.width = v.videoWidth
            c.height = v.videoHeight
            const ctx = c.getContext('2d', { willReadFrequently: true })
            if (!ctx) return 0
            ctx.drawImage(v, 0, 0)
            const cx = Math.floor(c.width / 2)
            const cy = Math.floor(c.height / 2)
            let maxG = 0
            try {
              const id = ctx.getImageData(cx - 2, cy - 2, 4, 4)
              for (let p = 0; p < id.data.length; p += 4) {
                maxG = Math.max(maxG, id.data[p + 1])
              }
            } catch {
              return 0
            }
            return maxG
          })
        },
        { message: 'grid video G channel when MSE has decoded', timeout: 20_000 },
      )
      .toBeGreaterThan(200)
  })
})
