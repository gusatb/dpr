/**
 * A single timesliced recording fragment. The rolling buffer holds an ordered list.
 * `tReceived` is a high-res timestamp when the blob became available (ondataavailable).
 * Optional `objectUrl` exists only if something called URL.createObjectURL for this exact blob; we revoke on pop.
 */
export type BufferChunk = {
  id: string
  blob: Blob
  tReceived: number
  /** Only set if this chunk is tied to a persistent object URL (must be revoked on discard). */
  objectUrl?: string
  /** True for the recorder's first fragment, which carries the WebM header. */
  hasHeader?: boolean
  /** Byte offset of the first Cluster that starts inside this fragment, or -1. */
  clusterOffset?: number
  /** Absolute timecode (s) of that Cluster. */
  clusterTimeSec?: number
}