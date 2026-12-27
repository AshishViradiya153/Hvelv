import "server-only";

import { randomUUID } from "node:crypto";

export type ShortNameIdGenerator = () => string;

export function shortNameId(): string {
  return randomUUID().replace(/-/g, "").slice(0, 8);
}

const MAX_NAME_LENGTH = 255;

export function collisionName(desired: string, id?: string): string {
  const suffix = ` (${id ?? shortNameId()})`;
  return `${desired.slice(0, Math.max(0, MAX_NAME_LENGTH - suffix.length))}${suffix}`;
}

export function resolveUniqueName(
  desired: string,
  isTaken: (candidate: string) => boolean,
  generateId: ShortNameIdGenerator = shortNameId,
  attempts = 4,
): string | null {
  if (!isTaken(desired)) return desired;
  for (let i = 0; i < attempts; i++) {
    const candidate = collisionName(desired, generateId());
    if (!isTaken(candidate)) return candidate;
  }
  return null;
}
