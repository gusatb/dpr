const EBML_ID = [0x1a, 0x45, 0xdf, 0xa3]
const CLUSTER_ID = [0x1f, 0x43, 0xb6, 0x75]
const TIMECODE_ID = 0xe7

function vintLength(first: number): number {
  if (first === 0) return 0
  let len = 1
  let mask = 0x80
  while (len <= 8 && (first & mask) === 0) {
    mask >>= 1
    len += 1
  }
  return len > 8 ? 0 : len
}

function matchesAt(bytes: Uint8Array, offset: number, pattern: readonly number[]): boolean {
  if (offset + pattern.length > bytes.length) return false
  for (let i = 0; i < pattern.length; i += 1) {
    if (bytes[offset + i] !== pattern[i]) return false
  }
  return true
}

export function startsWithEbmlHeader(bytes: Uint8Array): boolean {
  return matchesAt(bytes, 0, EBML_ID)
}

/**
 * First Cluster element whose header parses as `Cluster(size) > Timecode(value)`, so random byte
 * matches inside frame data are rejected. Timecode is in ms (MediaRecorder uses the default scale).
 */
export function findFirstCluster(bytes: Uint8Array): { offset: number; timeSec: number } | null {
  for (let o = 0; o + 8 < bytes.length; o += 1) {
    if (bytes[o] !== CLUSTER_ID[0] || !matchesAt(bytes, o, CLUSTER_ID)) continue
    let p = o + 4
    const sizeLen = vintLength(bytes[p] ?? 0)
    if (!sizeLen) continue
    p += sizeLen
    if (bytes[p] !== TIMECODE_ID) continue
    p += 1
    const tcSizeLen = vintLength(bytes[p] ?? 0)
    if (tcSizeLen !== 1) continue
    const tcLen = (bytes[p] ?? 0) & 0x7f
    p += 1
    if (tcLen < 1 || tcLen > 8 || p + tcLen > bytes.length) continue
    let tc = 0
    for (let i = 0; i < tcLen; i += 1) tc = tc * 256 + (bytes[p + i] ?? 0)
    return { offset: o, timeSec: tc / 1000 }
  }
  return null
}