const MAX_JSON_LIST_ITEMS = 500;
const MAX_RAW_LENGTH = 64_000;

/** JSON `string[]` parser: `ok:false` means malformed, not "missing". */
export function parseStringArray(
  raw: string | null | undefined,
): { ok: true; values: string[] } | { ok: false } {
  if (!raw) return { ok: true, values: [] };
  if (raw.length > MAX_RAW_LENGTH) return { ok: false };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false };
  }
  if (!Array.isArray(parsed) || !parsed.every((v) => typeof v === "string")) {
    return { ok: false };
  }
  const values = parsed.map((v: string) => v.trim()).filter(Boolean);
  if (values.length > MAX_JSON_LIST_ITEMS) return { ok: false };
  return { ok: true, values };
}
