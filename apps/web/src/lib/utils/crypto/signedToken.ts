import "server-only";

import { createHmac } from "node:crypto";
import { base64Url } from "@better-auth/utils/base64";

import { secureEqual } from "./secureEqual";

/** HMAC `body.signature` tokens; each caller owns its secret and payload checks. */

/** Sign a JSON-serializable payload into `${base64url(body)}.${base64url(sig)}`. */
export function signTokenPayload(payload: unknown, secret: string): string {
  const body = base64Url.encode(JSON.stringify(payload), { padding: false });
  const sig = createHmac("sha256", secret).update(body).digest();
  return `${body}.${base64Url.encode(sig, { padding: false })}`;
}

/** Null on any signature failure. Expiry is the caller's check (nowMs param). */
export function parseSignedToken(token: string, secret: string): unknown {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  let expected: string;
  try {
    expected = base64Url.encode(
      createHmac("sha256", secret).update(body).digest(),
      { padding: false },
    );
  } catch {
    return null;
  }

  if (!secureEqual(expected, sig)) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(base64Url.decode(body)).toString("utf8"));
  } catch {
    return null;
  }
}

export type ExpiringPayload = Record<string, unknown> & {
  v: 1;
  exp: number;
};

/** Parse a signed `{ v: 1, exp }` payload; null when invalid or expired. */
export function parseExpiringToken(
  token: string | null | undefined,
  secret: string,
  nowMs: number = Date.now(),
): ExpiringPayload | null {
  if (!token) return null;
  const payload = parseSignedToken(token, secret);
  if (!payload || typeof payload !== "object") return null;
  const { v, exp } = payload as { v?: unknown; exp?: unknown };
  if (v !== 1 || typeof exp !== "number" || exp <= nowMs / 1000) return null;
  return payload as ExpiringPayload;
}

/** Shape check only (v + exp + linkId) - signature and expiry are the caller's. */
export function hasTokenShape(
  payload: unknown,
): payload is { v: 1; exp: number; linkId: string } {
  if (!payload || typeof payload !== "object") return false;
  const p = payload as Record<string, unknown>;
  return (
    p["v"] === 1 &&
    typeof p["exp"] === "number" &&
    typeof p["linkId"] === "string"
  );
}
