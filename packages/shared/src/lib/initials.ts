function firstCodePoint(value: string, fallback: string): string {
  return [...value][0] ?? fallback;
}

export function initials(
  name: string | null | undefined,
  email?: string | null,
  fallback = "?",
): string {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  const firstPart = parts[0];
  const lastPart = parts.length > 1 ? parts[parts.length - 1] : undefined;
  const first = firstPart ? firstCodePoint(firstPart, "") : "";
  const last = lastPart ? firstCodePoint(lastPart, "") : "";
  const letters = (first + last).toUpperCase();
  if (letters) return letters;
  const fromEmail = email?.trim();
  return fromEmail
    ? firstCodePoint(fromEmail, fallback).toUpperCase()
    : fallback;
}
