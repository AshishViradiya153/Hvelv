import "server-only";

import type { NextRequest } from "next/server";

import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";

function requireKey(): string {
  const key = env.INTERNAL_API_KEY?.trim();
  if (!key) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Internal API is not configured",
    });
  }
  return key;
}

function parseBearerToken(authorization: string | null): string | null {
  if (!authorization?.startsWith("Bearer ")) return null;
  const token = authorization.slice("Bearer ".length).trim();
  return token.length > 0 ? token : null;
}

export function assertInternalAuth(request: NextRequest): void {
  const expected = requireKey();
  const token = parseBearerToken(request.headers.get("authorization"));

  if (!token || !secureEqual(token, expected)) {
    throw new ApiError({
      code: "unauthorized",
      message: "Unauthorized",
    });
  }
}

export function internalAuthHeader(): Record<string, string> {
  return { Authorization: `Bearer ${requireKey()}` };
}
