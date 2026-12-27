/* @license Enterprise */

import { createHash, randomUUID } from "node:crypto";

export function hashedIdempotencyKey(
  prefix: string,
  fields: readonly (string | number)[],
  idempotencyKey?: string | null,
): string {
  const providedKey = idempotencyKey?.trim();
  const nonce = providedKey ? providedKey : randomUUID();
  const digest = createHash("sha256")
    .update([...fields.map(String), nonce].join("\0"))
    .digest("hex");
  return `${prefix}-${digest}`;
}
