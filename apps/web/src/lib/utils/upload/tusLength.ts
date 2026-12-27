/** Deferred TUS length bypasses plan checks; both surfaces require a concrete length. */
export function hasConcreteUploadLength(
  size: number | null | undefined,
): size is number {
  return typeof size === "number" && Number.isFinite(size) && size >= 0;
}

const DEFERRED_LENGTH_MESSAGE =
  "Upload-Length is required (deferred length is not supported)";

/** Both TUS surfaces reject deferred length; keep the response identical. */
export function deferredLengthTusError(): { status_code: 400; body: string } {
  return { status_code: 400, body: DEFERRED_LENGTH_MESSAGE };
}
