import { fetchFile } from '@ffmpeg/util'
import type { BufferChunk } from '@/hooks/types'
import { buildPlayableWebm } from '@/lib/buffer-blob'
import { getFFmpeg } from '@/lib/ffmpeg/loader'

const IN = 'in.webm'
const OUT_MP4 = 'out.mp4'
const OUT_WEBM = 'out.webm'

export type ExportResult = { blob: Blob; filename: string; mime: string }

/**
 * Exports a sub-range of the rolling / frozen buffer:
 * 1) Pick only the fragments between the Cluster at/before the start and the Cluster after the end, using
 *    each fragment's parsed Cluster timecode — never the whole buffer unless selected.
 * 2) Prefix the WebM init segment (the header fragment may have been trimmed), write into ffmpeg MEMFS,
 *    and trim to exact [startSec, endSec] (relative to the first frame of the replay).
 * 3) Transcode to MP4 when the wasm build has x264; otherwise remux to WebM with -c copy.
 */
export async function exportBufferTimeRange(
  allChunks: Readonly<BufferChunk[]>,
  initSegment: Blob | null,
  rangeStartSec: number,
  rangeEndSec: number,
  sourceMime: string = 'video/webm',
  onLog?: (message: string) => void,
): Promise<ExportResult> {
  if (allChunks.length === 0) {
    throw new Error('Nothing recorded yet')
  }
  const t0 = Math.max(0, rangeStartSec)
  const t1 = Math.max(t0, rangeEndSec)
  if (t1 - t0 < 0.05) {
    throw new Error('Select a range longer than ~0.05s')
  }

  const whole = buildPlayableWebm(allChunks, initSegment, sourceMime)
  if (!whole) {
    throw new Error('Recording has no decodable header')
  }
  const list = allChunks.slice(whole.startIndex)
  const abs0 = whole.startTimeSec + t0
  const abs1 = whole.startTimeSec + t1
  const isCluster = (c: BufferChunk) => (c.clusterOffset ?? -1) >= 0 && c.clusterTimeSec !== undefined
  let j = 0
  for (let i = 0; i < list.length; i += 1) {
    const c = list[i]!
    if (isCluster(c) && c.clusterTimeSec! <= abs0) j = i
  }
  let k = list.length - 1
  for (let i = j + 1; i < list.length; i += 1) {
    const c = list[i]!
    if (isCluster(c) && c.clusterTimeSec! > abs1) {
      k = i
      break
    }
  }
  const sub = buildPlayableWebm(list.slice(j, k + 1), initSegment, sourceMime)
  if (!sub || sub.blob.size === 0) {
    throw new Error('Empty concatenation for export')
  }
  const pre = sub.blob

  const ss = Math.max(0, abs0 - sub.startTimeSec)
  const dur = Math.max(0.1, t1 - t0)

  const ffmpeg = await getFFmpeg()
  if (onLog) {
    ffmpeg.on('log', ({ message }) => onLog(message))
  }
  for (const f of [IN, OUT_MP4, OUT_WEBM]) {
    try {
      await ffmpeg.deleteFile(f)
    } catch {
      // not present
    }
  }
  // fetchFile is the documented bridge for File/Blob → MEMFS; keeps one Uint8Array copy, then we can GC `pre`.
  await ffmpeg.writeFile(IN, await fetchFile(pre))

  const h264: string[] = [
    '-i',
    IN,
    '-ss',
    String(ss),
    '-t',
    String(dur),
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-c:a',
    'aac',
    OUT_MP4,
  ]
  let code = await ffmpeg.exec(h264, undefined)
  if (code === 0) {
    const b = (await ffmpeg.readFile(OUT_MP4)) as Uint8Array
    try {
      await ffmpeg.deleteFile(IN)
    } catch {
      // ignore
    }
    try {
      await ffmpeg.deleteFile(OUT_MP4)
    } catch {
      // ignore
    }
    return {
      blob: new Blob([new Uint8Array(b)], { type: 'video/mp4' }),
      filename: 'motion-clip.mp4',
      mime: 'video/mp4',
    }
  }
  onLog?.(`H.264/AAC transcode not available (code ${code}). Trying copy remux to WebM…`)
  const copy: string[] = ['-i', IN, '-ss', String(ss), '-t', String(dur), '-c', 'copy', OUT_WEBM]
  code = await ffmpeg.exec(copy, undefined)
  if (code === 0) {
    const b = (await ffmpeg.readFile(OUT_WEBM)) as Uint8Array
    for (const f of [IN, OUT_WEBM]) {
      try {
        await ffmpeg.deleteFile(f)
      } catch {
        // ignore
      }
    }
    return {
      blob: new Blob([new Uint8Array(b)], { type: 'video/webm' }),
      filename: 'motion-clip.webm',
      mime: 'video/webm',
    }
  }
  for (const f of [IN, OUT_MP4, OUT_WEBM]) {
    try {
      await ffmpeg.deleteFile(f)
    } catch {
      // ignore
    }
  }
  throw new Error('FFmpeg could not create an export. Your browser’s wasm build may be missing H.264.')
}
