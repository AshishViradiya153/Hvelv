export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EMAIL_MAX_LENGTH = 254;

/** Trim + lowercase, with no validation: for callers that only need a stable key. */
export function canonicalEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalizeEmail(raw: string): string | null {
  const email = canonicalEmail(raw);
  return email.length <= EMAIL_MAX_LENGTH && EMAIL_REGEX.test(email)
    ? email
    : null;
}

export function uniqEmails(emails: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of emails) {
    const email = normalizeEmail(raw);
    if (!email || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }

  return out;
}

export function isSingleEmail(text: string): boolean {
  const trimmed = text.trim();
  return Boolean(
    trimmed && !/\s/.test(trimmed) && EMAIL_REGEX.test(trimmed.toLowerCase()),
  );
}
