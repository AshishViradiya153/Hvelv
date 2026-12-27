/** Escape `%`, `_`, `\` so user input matches literally in LIKE/ILIKE. */
export function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, "\\$&");
}
