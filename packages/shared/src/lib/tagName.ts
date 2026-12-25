// Control characters (newlines, tabs, NUL, ...) and bidi overrides can break
// or visually spoof tag labels across the app; folder names already reject
// \p{Cc}, so tag names reject that plus the bidi control set.
const TAG_NAME_INVALID_CHARS =
  /[\p{Cc}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u;

export function hasInvalidTagNameChars(value: string): boolean {
  return TAG_NAME_INVALID_CHARS.test(value);
}
