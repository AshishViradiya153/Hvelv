const TRUE = new Set(["true", "yes", "1", "y"]);
const FALSE = new Set(["false", "no", "0", "n"]);

export function parseCsvBool(value: string | undefined): boolean | undefined {
  if (!value?.trim()) return undefined;
  const lower = value.trim().toLowerCase();
  if (TRUE.has(lower)) return true;
  if (FALSE.has(lower)) return false;
  return undefined;
}

export function isValidCsvBool(value: string): boolean {
  return parseCsvBool(value) !== undefined;
}

export function effectiveCsvBool(value: string, fallback: boolean): boolean {
  return parseCsvBool(value) ?? fallback;
}

export function toCsvBoolCell(fallback: boolean, on: boolean): string {
  const explicit = on ? "true" : "false";
  const def = fallback ? "true" : "false";
  return explicit === def ? "" : explicit;
}
