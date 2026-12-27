export const LINK_DESCRIPTION_MAX_LENGTH = 500;

export function normalizeLinkDescription(
  value: string | null | undefined,
): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
