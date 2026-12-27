/** Canonical NFC + trim + lowercase key for case-insensitive name comparison.
 * Mirrors the DB expression `lower(btrim(normalize(name, NFC)))`. */
export function nameKeyOf(name: string): string {
  return name.normalize("NFC").trim().toLowerCase();
}
