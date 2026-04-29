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
}
