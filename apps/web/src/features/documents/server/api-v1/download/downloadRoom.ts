/** Prefer the requested room only when the actor can actually see it. */
export function pickDownloadDataroom(
  requested: string | undefined,
  visible: readonly string[],
): string | undefined {
  return requested && visible.includes(requested) ? requested : visible[0];
}
