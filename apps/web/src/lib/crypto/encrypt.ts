import "server-only";

import crypto from "node:crypto";

import { env } from "@/lib/env";

const V1 = "v1:";

function restKey(): Buffer {
  const key = Buffer.from(env.DATA_ENCRYPTION_KEY, "base64");
  if (key.length !== 32) {
    throw new Error("Invalid DATA_ENCRYPTION_KEY (must decode to 32 bytes)");
  }
  return key;
}

function encWith(plain: string, key: Buffer, aad?: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  if (aad != null) cipher.setAAD(Buffer.from(aad, "utf8"));
  const ct = Buffer.concat([
    cipher.update(Buffer.from(plain, "utf8")),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${V1}${iv.toString("base64")}.${tag.toString("base64")}.${ct.toString("base64")}`;
}

function decWith(payload: string, key: Buffer, aad?: string): string {
  if (!payload.startsWith(V1)) {
    throw new Error("Unsupported encrypted payload version");
  }
  const rest = payload.slice(V1.length);
  const [ivB64, tagB64, ctB64] = rest.split(".");
  if (!ivB64 || !tagB64 || !ctB64) {
    throw new Error("Invalid encrypted payload encoding");
  }
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const ct = Buffer.from(ctB64, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  if (aad != null) decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(ct), decipher.final()]);
  return plain.toString("utf8");
}

export function enc(plain: string): string {
  return encWith(plain, restKey());
}

export function dec(payload: string): string {
  return decWith(payload, restKey());
}

/** Context-bound variants: AAD ties ciphertext to its owner context, so a transplanted
 * ciphertext fails authentication. */
export function encBound(plain: string, context: string): string {
  return encWith(plain, restKey(), context);
}

export function decBound(payload: string, context: string): string {
  return decWith(payload, restKey(), context);
}

function isEnc(value: string): boolean {
  return value.startsWith(V1);
}

/** Encrypt dataroom text (comments, Q&A). Skips empty / already-encrypted. */
export function encText(plain: string): string {
  if (!plain) return plain;
  if (isEnc(plain)) return plain;
  return enc(plain);
}

/** Decrypt dataroom text; unencrypted values are returned unchanged. */
export function decText(stored: string): string {
  if (!stored || !isEnc(stored)) return stored;
  try {
    return dec(stored);
  } catch {
    return stored;
  }
}

/** Unlike `decText`, corrupt ciphertext throws: undecryptable bytes would break delivery signatures. */
export function decSecretStrict(stored: string): string {
  if (!stored || !isEnc(stored)) return stored;
  return dec(stored);
}
