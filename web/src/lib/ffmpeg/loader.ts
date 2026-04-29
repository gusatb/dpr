import { FFmpeg } from '@ffmpeg/ffmpeg'
import { toBlobURL } from '@ffmpeg/util'
// Vite/rolldown: resolve assets without relying on @ffmpeg/core package `exports` subpaths
const coreJs = new URL('../../../node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.js', import.meta.url).href
const coreWasm = new URL('../../../node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm', import.meta.url).href

let singleton: FFmpeg | null = null
let loadPromise: Promise<FFmpeg> | null = null

/**
 * Lazy-loads ffmpeg.wasm once. Uses Vite `?url` assets so the worker fetches
 * the exact versions shipped in node_modules (predictable, deployable to Vercel / CDN).
 */
export function getFFmpeg(): Promise<FFmpeg> {
  if (singleton) return Promise.resolve(singleton)
  if (loadPromise) return loadPromise

  loadPromise = (async () => {
    const ffmpeg = new FFmpeg()
    const coreURL = await toBlobURL(coreJs, 'text/javascript')
    const wasmURL = await toBlobURL(coreWasm, 'application/wasm')
    // Memory: toBlobURL copies to blob:// URLs, avoiding repeated network fetch from worker.
    await ffmpeg.load({ coreURL, wasmURL })
    singleton = ffmpeg
    return ffmpeg
  })()

  return loadPromise
}

/**
 * Tears down the engine if you need to reclaim the worker (rare; mostly for long-lived SPAs on low-memory devices).
 */
export function terminateFFmpeg() {
  if (singleton) {
    singleton.terminate()
    singleton = null
  }
  loadPromise = null
}
