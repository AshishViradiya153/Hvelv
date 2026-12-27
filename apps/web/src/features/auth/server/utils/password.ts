import "server-only";

import crypto from "crypto";
import { hash as argon2Hash, verify as argon2Verify } from "@node-rs/argon2";

import { env } from "@/lib/env";

function getPasswordSecret(): string {
  const secret = env.PASSWORD_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("PASSWORD_SECRET is required in production");
    }
    console.warn(
      "⚠️  PASSWORD_SECRET is not set in environment variables. Using default (less secure).",
    );
    return "";
  }
  return secret;
}

function combinePasswordWithSecret(password: string): string {
  const secret = getPasswordSecret();
  if (!secret) {
    return password;
  }
  return crypto.createHmac("sha256", secret).update(password).digest("hex");
}

function isArgon2Hash(value: string): boolean {
  return value.startsWith("$argon2");
}

/** Hashes a link access password with Argon2id (one-way). */
async function hashLinkPwd(password: string): Promise<string> {
  if (!password) return "";
  const peppered = combinePasswordWithSecret(password);
  return argon2Hash(peppered, {
    algorithm: 2,
    memoryCost: 19456,
    timeCost: 3,
  });
}

export async function verifyLinkPwd(
  plain: string,
  stored: string,
): Promise<boolean> {
  if (!stored || !plain) return false;

  if (!isArgon2Hash(stored)) return false;

  try {
    return await argon2Verify(stored, combinePasswordWithSecret(plain));
  } catch {
    return false;
  }
}

export async function prepLinkPwd(
  enablePassword: boolean | undefined,
  password: string | undefined,
  existingStoredPassword?: string | null,
): Promise<string | undefined> {
  if (enablePassword === false) {
    return "";
  }

  // Omitted flag + supplied password means intended protection: never silently drop a password into
  // an unprotected link. (After the explicit-false return above, falsy here means undefined.)
  if (!enablePassword && !password?.trim()) {
    return undefined;
  }

  const trimmed = password?.trim();
  if (trimmed) {
    if (existingStoredPassword && trimmed === existingStoredPassword) {
      return existingStoredPassword;
    }
    return hashLinkPwd(trimmed);
  }

  if (existingStoredPassword) {
    return existingStoredPassword;
  }

  return undefined;
}
