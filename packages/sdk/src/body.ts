// fetch types only accept ArrayBuffer-backed views; SAB-backed views are
// copied so the request body bytes stay identical.
export function toRequestBody(
  view: ArrayBufferView<ArrayBufferLike>,
): NonNullable<RequestInit["body"]> {
  const buffer = view.buffer;
  if (buffer instanceof ArrayBuffer) {
    return new Uint8Array(buffer, view.byteOffset, view.byteLength);
  }
  const copy = new Uint8Array(view.byteLength);
  copy.set(new Uint8Array(buffer, view.byteOffset, view.byteLength));
  return copy;
}
