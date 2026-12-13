/**
 * One MediaSource + one SourceBuffer for **sequential** WebM fragments from a shared
 * `MediaRecorder` **broadcast** (this pipeline may be one of N independent decoders in the UI).
 * `sourceopen` is triggered when a **React**-mounted `&lt;video src=objectURL&gt;` attaches; there is
 * no hidden “opener” element in this class.
 */
export class MseWebmPipeline {
  private readonly mediaSource: MediaSource
  private objectUrl: string
  private sourceBuffer: SourceBuffer | null = null
  private readonly queue: ArrayBuffer[] = []
  private readonly mimeType: string
  private isEnded = false
  private ready = false
  private gcId: number | null = null
  private startPromise: Promise<void> | null = null

  constructor(config: { codecMime: string }) {
    this.mimeType = config.codecMime
    this.mediaSource = new MediaSource()
    this.objectUrl = URL.createObjectURL(this.mediaSource)
  }

  get url() {
    return this.objectUrl
  }

  /**
   * `SourceBuffer.buffered` throws once the MediaSource closes (decode error, element detached), so every
   * read goes through here; callers run inside React effects and must never throw.
   */
  private bufferedRanges(): TimeRanges | null {
    const sb = this.sourceBuffer
    if (!sb || this.mediaSource.readyState === 'closed') return null
    try {
      return sb.buffered
    } catch {
      return null
    }
  }

  getLiveEdgeSec(): number {
    const b = this.bufferedRanges()
    if (!b || b.length === 0) return 0
    return b.end(b.length - 1)
  }

  getBufferedStartSec(): number {
    const b = this.bufferedRanges()
    if (!b || b.length === 0) return 0
    return b.start(0)
  }

  /**
   * Resolves when `sourceopen` has fired and the SourceBuffer exists. The corresponding
   * `&lt;video src={url}&gt;` must be mounted in the same document so the MediaSource can open.
   */
  start(): Promise<void> {
    if (this.startPromise) return this.startPromise
    if (this.mediaSource.readyState === 'open') {
      this.attachSourceBuffer()
      this.ready = true
      this.startPromise = Promise.resolve()
      return this.startPromise
    }
    this.startPromise = new Promise((resolve, reject) => {
      if (this.ready) {
        resolve()
        return
      }
      const t = 15_000
      const d = window.setTimeout(() => {
        this.mediaSource.removeEventListener('sourceopen', onOpen)
        reject(new Error('MSE: sourceopen timeout (is the &lt;video&gt; mounted with this URL?)'))
      }, t)
      const onOpen = () => {
        clearTimeout(d)
        this.mediaSource.removeEventListener('sourceopen', onOpen)
        try {
          this.attachSourceBuffer()
          this.ready = true
          resolve()
        } catch (e) {
          reject(e)
        }
      }
      this.mediaSource.addEventListener('sourceopen', onOpen)
    })
    return this.startPromise
  }

  private attachSourceBuffer() {
    if (this.sourceBuffer) return
    if (!('MediaSource' in window) || !MediaSource.isTypeSupported(this.mimeType)) {
      throw new Error(`MSE: unsupported type ${this.mimeType}`)
    }
    const sb = this.mediaSource.addSourceBuffer(this.mimeType)
    this.sourceBuffer = sb
    sb.addEventListener('updateend', this.drain)
    sb.addEventListener('error', () => {
      if (import.meta.env.DEV) {
        // eslint-disable-next-line no-console
        console.error('[MseWebmPipeline] SourceBuffer error')
      }
    })
  }

  /**
   * Own copy of the fragment (broadcast calls one `read` then `slice(0)` per destination).
   */
  appendArrayBufferCopy(fragment: ArrayBuffer) {
    this.queue.push(fragment.slice(0))
    this.drain()
  }

  async appendFromBlob(blob: Blob): Promise<void> {
    const ab = await blob.arrayBuffer()
    this.appendArrayBufferCopy(ab)
  }

  private drain = () => {
    const sb = this.sourceBuffer
    if (!sb) return
    if (this.mediaSource.readyState !== 'open' || this.isEnded) return
    if (sb.updating) return
    if (this.queue.length === 0) return
    const next = this.queue.shift()!
    try {
      if (this.mediaSource.readyState === 'open' && !this.isEnded) {
        sb.appendBuffer(next)
      }
    } catch (e) {
      this.queue.unshift(next)
      if (e instanceof Error && (e as DOMException).name === 'QuotaExceededError') {
        if (import.meta.env.DEV) {
          // eslint-disable-next-line no-console
          console.warn('[MseWebmPipeline] QuotaExceeded — will prune and retry on next pass')
        }
        return
      }
      if (import.meta.env.DEV) {
        // eslint-disable-next-line no-console
        console.error('[MseWebmPipeline] appendBuffer', e)
      }
    }
  }

  tryPruneFromLeft(maxBufferedSec: number, notBefore: number) {
    const sb = this.sourceBuffer
    if (!sb) return
    if (this.mediaSource.readyState !== 'open' || this.isEnded) return
    if (sb.updating) return
    const a = this.bufferedRanges()
    if (!a || a.length === 0) return

    const start0 = a.start(0)
    const end0 = a.end(0)
    const dur = end0 - start0
    if (dur <= maxBufferedSec) return

    const toCut = dur - maxBufferedSec
    let removeTo = start0 + toCut
    removeTo = Math.min(removeTo, notBefore - 0.25)
    if (removeTo <= start0 + 0.05) return
    try {
      if (import.meta.env.DEV) {
        // eslint-disable-next-line no-console
        console.info('[MseWebmPipeline] sourceBuffer.remove', { start0, removeTo, dur, maxBufferedSec })
      }
      sb.remove(start0, removeTo)
    } catch {
      // ignore
    }
  }

  startGc(
    getMaxBufferedSec: () => number,
    getSafeNotBefore: () => number,
    everyMs: number = 30_000,
  ) {
    this.stopGc()
    this.gcId = window.setInterval(() => {
      this.attemptPruneWith(getMaxBufferedSec, getSafeNotBefore)
    }, everyMs)
  }

  stopGc() {
    if (this.gcId != null) {
      clearInterval(this.gcId)
      this.gcId = null
    }
  }

  private attemptPruneWith(getMaxBufferedSec: () => number, getSafeNotBefore: () => number) {
    const sb = this.sourceBuffer
    if (!sb) return
    if (sb.updating) {
      const onEnd = () => {
        this.attemptPruneWith(getMaxBufferedSec, getSafeNotBefore)
      }
      sb.addEventListener('updateend', onEnd, { once: true })
      return
    }
    this.tryPruneFromLeft(getMaxBufferedSec(), getSafeNotBefore())
  }

  destroy() {
    this.stopGc()
    this.queue.length = 0
    this.isEnded = true
    this.sourceBuffer?.removeEventListener('updateend', this.drain)
    this.sourceBuffer = null
    try {
      if (this.mediaSource.readyState === 'open') {
        this.mediaSource.endOfStream()
      }
    } catch {
      // ignore
    }
    URL.revokeObjectURL(this.objectUrl)
  }
}

/**
 * Picks a codec string for `addSourceBuffer` that matches a MediaRecorder `mime` when possible.
 */
export function mseTypeFromRecorderMime(mime: string): string {
  if (MediaSource.isTypeSupported(mime)) {
    return mime
  }
  if (mime.includes('vp8')) {
    if (MediaSource.isTypeSupported('video/webm;codecs="vp8,opus"')) return 'video/webm;codecs="vp8,opus"'
    if (MediaSource.isTypeSupported('video/webm;codecs=vp8,opus')) return 'video/webm;codecs=vp8,opus'
  }
  if (mime.includes('vp9')) {
    if (MediaSource.isTypeSupported('video/webm;codecs="vp9,opus"')) return 'video/webm;codecs="vp9,opus"'
  }
  return 'video/webm;codecs="vp8,opus"'
}
