import "server-only";

import { decSecretStrict, enc } from "@/lib/crypto/encrypt";

/** Values may carry receiver credentials, so they are encrypted at rest. */
export function sealHeaders(
  headers: Record<string, string> | null,
): Record<string, string> | null {
  if (!headers) return null;
  return Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [name, enc(value)]),
  );
}

/** Throws on a corrupt value: sending it would fail auth on every delivery. */
export function openHeaders(
  stored: Record<string, string> | null,
): Record<string, string> | null {
  if (!stored) return null;
  return Object.fromEntries(
    Object.entries(stored).map(([name, value]) => [
      name,
      decSecretStrict(value),
    ]),
  );
}

export function headerNames(stored: Record<string, string> | null): string[] {
  return Object.keys(stored ?? {});
}
