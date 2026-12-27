import { createHMAC } from "@better-auth/utils/hmac";

/** Single-use 1-hour admin-issued codes; uppercase-only alphabet. */
const RECOVERY_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const RECOVERY_CODE_LENGTH = 20;

export function generateRecoveryCode(): string {
  // Rejection sampling: 31-symbol alphabet does not divide 256, so a
  // plain modulo would bias the first symbols.
  const limit = 256 - (256 % RECOVERY_ALPHABET.length);
  let raw = "";
  while (raw.length < RECOVERY_CODE_LENGTH) {
    const bytes = new Uint8Array(RECOVERY_CODE_LENGTH);
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte < limit && raw.length < RECOVERY_CODE_LENGTH) {
        raw += RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length];
      }
    }
  }
  return [0, 5, 10, 15].map((start) => raw.slice(start, start + 5)).join("-");
}

export function normalizeRecoveryCode(input: string): string {
  return input.replace(/[\s-]/g, "").toUpperCase();
}

/** Keyed hash stored at rest; the plaintext code is shown exactly once. */
export async function hashRecoveryCode(
  secret: string,
  normalizedCode: string,
): Promise<string> {
  return createHMAC("SHA-256", "hex").sign(
    secret,
    `2fa-recovery:${normalizedCode}`,
  );
}
