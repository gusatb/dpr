import { fetchFile } from '@ffmpeg/util'
import type { BufferChunk } from '@/hooks/types'
import { buildConcatenatedBuffer } from '@/lib/buffer-blob'
import { timeRangeToChunkIndexRange } from '@/lib/buffer-math'
import { getFFmpeg } from '@/lib/ffmpeg/loader'
import { CHUNK_TIMESLICE_SEC } from '@/hooks/chunk-constants'

const IN = 'in.webm'
const OUT_MP4 = 'out.mp4'
const OUT_WEBM = 'out.webm'

export type ExportResult = { blob: Blob; filename: string; mime: string }

/**
 * Exports a sub-range of the rolling / frozen buffer:
 * 1) Pick only the chunk rows that intersect the requested seconds — never the whole 5+ minutes unless selected.
 * 2) Build one smaller Blob; write into ffmpeg MEMFS; trim to exact [startSec, endSec] (relative to buffer t=0)
 *    so the cut matches the on-screen range slider, not just chunk edges.
 * 3) Transcode to MP4 when the wasm build has x264; otherwise remux to WebM with -c copy.
 */
export async function exportBufferTimeRange(
  allChunks: Readonly<BufferChunk[]>,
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

  const { start: i0, end: i1 } = timeRangeToChunkIndexRange(t0, t1, CHUNK_TIMESLICE_SEC, allChunks.length)
  if (i1 < i0) {
    throw new Error('No chunks mapped to the selection')
  }
  const subset = allChunks.slice(i0, i1 + 1)
  const pre = buildConcatenatedBuffer(subset, sourceMime)
  if (pre.size === 0) {
    throw new Error('Empty concatenation for export')
  }

  // How far [t0, t1] is into the aligned chunk band (seconds from the first *included* chunk).
  const bandStartSec = i0 * CHUNK_TIMESLICE_SEC
  const ss = Math.max(0, t0 - bandStartSec)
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
