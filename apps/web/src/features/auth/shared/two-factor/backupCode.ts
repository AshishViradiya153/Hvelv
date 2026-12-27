/** Codes are case-sensitive mixed-case: fix whitespace/hyphens only. */
export function normalizeBackupCode(input: string): string {
  const compact = input.replace(/[\s-]/g, "");
  if (compact.length === 10) {
    return `${compact.slice(0, 5)}-${compact.slice(5)}`;
  }
  return compact;
}
