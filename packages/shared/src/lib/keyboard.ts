/** Lowercased key of a keyboard event; "" when it carries none (synthetic events can omit `key`). */
export function keyboardKey(event: { key?: string | undefined }): string {
  return typeof event.key === "string" ? event.key.toLowerCase() : "";
}
