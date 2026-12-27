import "server-only";

import type { Link } from "@hvelv/db";
import { normalizeEmail } from "@hvelv/shared/lib/recipientEmails";

interface ParentLinkOk {
  ok: true;
  link: Link;
}

interface ParentLinkErr {
  ok: false;
  code: "NOT_FOUND" | "ARCHIVED" | "INACTIVE" | "EXPIRED";
  message: string;
}

export type ValidateParentLink = ParentLinkOk | ParentLinkErr;

export function validateParentLink(link: Link | null): ValidateParentLink {
  if (!link) {
    return { ok: false, code: "NOT_FOUND", message: "Link not found" };
  }
  if (link.isArchived) {
    return { ok: false, code: "ARCHIVED", message: "Link is archived" };
  }
  if (!link.isActive) {
    return { ok: false, code: "INACTIVE", message: "Link is inactive" };
  }
  if (link.expiresAt && link.expiresAt < new Date()) {
    return { ok: false, code: "EXPIRED", message: "Link has expired" };
  }
  return { ok: true, link };
}

export function validateEmails(emails: string[]): {
  valid: string[];
  invalid: string[];
} {
  const valid: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();

  for (const raw of emails) {
    const email = raw.trim().toLowerCase();
    if (!email) continue;
    if (seen.has(email)) continue;
    seen.add(email);
    if (normalizeEmail(email) !== null) {
      valid.push(email);
    } else {
      invalid.push(raw.trim());
    }
  }

  return { valid, invalid };
}
