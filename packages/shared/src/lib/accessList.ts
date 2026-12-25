import { isValidHostname } from "./domain.js";
import { EMAIL_REGEX } from "./recipientEmails.js";

const LEADING_WRAP_PATTERN = /^[<(["']+/;
const TRAILING_WRAP_PATTERN = /[>)",.;:!?\]]+$/;

export function cleanAccessToken(token: string): string {
  return token
    .trim()
    .replace(LEADING_WRAP_PATTERN, "")
    .replace(TRAILING_WRAP_PATTERN, "")
    .trim();
}

function isAccessEmail(value: string): boolean {
  const normalized = normalizeAccessEntry(value);
  return normalized !== null && !normalized.startsWith("@");
}

export function normalizeAccessEntry(raw: string): string | null {
  const item = cleanAccessToken(raw);
  if (!item) return null;

  if (item.includes("*")) return null;

  if (EMAIL_REGEX.test(item)) {
    const atIndex = item.lastIndexOf("@");
    const domain = item.slice(atIndex + 1);
    if (isValidHostname(domain)) {
      return item.toLowerCase();
    }
    return null;
  }

  const bare = item.startsWith("@") ? item.slice(1) : item;
  if (isValidHostname(bare)) {
    return item.startsWith("@") ? item.toLowerCase() : `@${item.toLowerCase()}`;
  }

  return null;
}

export function uniqAccessItems(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of items) {
    const normalized = normalizeAccessEntry(raw);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }

  return out;
}

export function formatAccessList(items: string[]): string {
  return uniqAccessItems(items).join(", ");
}

export function parseAccessList(text: string): string[] {
  return parseAccessListText(text);
}

export function parseAccessListText(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const tokens = trimmed
    .split(/[,;\n\r\t]+/)
    .flatMap((chunk) => chunk.split(/\s+/))
    .flatMap((token) => {
      const trimmedToken = token.trim();
      return trimmedToken ? [trimmedToken] : [];
    });

  return uniqAccessItems(tokens);
}

export type AccessParse = {
  valid: string[];
  invalid: string[];
  emails: string[];
  domains: string[];
};

export function parseAccessInput(text: string): AccessParse {
  const trimmed = text.trim();
  if (!trimmed) {
    return { valid: [], invalid: [], emails: [], domains: [] };
  }

  const valid: string[] = [];
  const invalid: string[] = [];
  const emails: string[] = [];
  const domains: string[] = [];

  const seen = new Set<string>();
  for (const raw of trimmed.split(",")) {
    const token = raw.trim();
    if (!token) continue;
    const normalized = normalizeAccessEntry(token);
    if (!normalized) {
      invalid.push(token);
      continue;
    }
    // Dedupe against what the UI shows, not what was pasted.
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    valid.push(normalized);
    if (isAccessEmail(normalized)) {
      emails.push(normalized);
    } else {
      domains.push(normalized);
    }
  }

  return { valid, invalid, emails, domains };
}

export function parseEnabledAccess(
  text: string | undefined,
  enabled: boolean | undefined,
): string[] {
  if (!enabled || !text?.trim()) return [];
  return parseAccessList(text);
}

export function accessListConflicts(
  allowList: string | undefined,
  denyList: string | undefined,
): string[] {
  if (!allowList?.trim() || !denyList?.trim()) return [];

  const allowItems = parseAccessList(allowList);
  const denyItems = parseAccessList(denyList);
  if (allowItems.length === 0 || denyItems.length === 0) return [];

  const allowSet = new Set(allowItems);
  const denySet = new Set(denyItems);
  const conflicts = new Set<string>();

  for (const item of allowItems) {
    if (denySet.has(item)) {
      conflicts.add(item);
      continue;
    }
    if (isAccessEmail(item)) {
      const domain = `@${item.slice(item.lastIndexOf("@") + 1)}`;
      if (denySet.has(domain)) conflicts.add(item);
    }
  }

  // Symmetric case: an allow-domain grants everyone at the domain, including
  // the user the deny-list excludes by email.
  for (const item of denyItems) {
    if (!isAccessEmail(item)) continue;
    const domain = `@${item.slice(item.lastIndexOf("@") + 1)}`;
    if (allowSet.has(domain)) conflicts.add(item);
  }

  return [...conflicts];
}

export function splitAccessByKind(items: string[]): {
  emails: string[];
  domains: string[];
} {
  const emails: string[] = [];
  const domains: string[] = [];

  for (const item of uniqAccessItems(items)) {
    if (isAccessEmail(item)) {
      emails.push(item);
    } else {
      domains.push(item);
    }
  }

  return { emails, domains };
}

/** Cap inline entries so a large paste cannot blow up a toast or form error. */
export function accessListConflictSummary(
  conflicts: string[],
  max = 3,
): { list: string; hidden: number } {
  return {
    list: conflicts.slice(0, max).join(", "),
    hidden: Math.max(0, conflicts.length - max),
  };
}
