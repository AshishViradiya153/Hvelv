import "server-only";

import { importPKCS8, SignJWT } from "jose";

import { env } from "@/lib/env";

/** Apple max secret lifetime is ~6 months; stay under that. */
const APPLE_CLIENT_SECRET_TTL_SEC = 180 * 24 * 60 * 60;

function normalizePrivateKey(privateKey: string): string {
  const trimmed = privateKey.trim();
  // Single-line env values often use literal `\n`.
  return trimmed.includes("\\n") ? trimmed.replace(/\\n/g, "\n") : trimmed;
}

export async function generateAppleClientSecret(params: {
  clientId: string;
  teamId: string;
  keyId: string;
  privateKey: string;
}): Promise<string> {
  const clientId = params.clientId.trim();
  const teamId = params.teamId.trim();
  const keyId = params.keyId.trim();
  const privateKey = normalizePrivateKey(params.privateKey);

  if (!clientId || !teamId || !keyId || !privateKey) {
    throw new Error(
      "Apple Sign In is misconfigured: APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, and APPLE_PRIVATE_KEY are required.",
    );
  }

  const key = await importPKCS8(privateKey, "ES256");
  const now = Math.floor(Date.now() / 1000);

  return new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: keyId })
    .setIssuer(teamId)
    .setSubject(clientId)
    .setAudience("https://appleid.apple.com")
    .setIssuedAt(now)
    .setExpirationTime(now + APPLE_CLIENT_SECRET_TTL_SEC)
    .sign(key);
}

export type AppleServerCredentials = {
  clientId: string;
  teamId: string;
  keyId: string;
  privateKey: string;
};

/** Trimmed values: whitespace-only env entries count as missing. */
export function appleServerCredentials(): AppleServerCredentials | null {
  const clientId = env.APPLE_CLIENT_ID?.trim();
  const teamId = env.APPLE_TEAM_ID?.trim();
  const keyId = env.APPLE_KEY_ID?.trim();
  const privateKey = env.APPLE_PRIVATE_KEY?.trim();
  if (!clientId || !teamId || !keyId || !privateKey) return null;
  return { clientId, teamId, keyId, privateKey };
}

export function hasAppleServerCredentials(): boolean {
  return appleServerCredentials() !== null;
}
