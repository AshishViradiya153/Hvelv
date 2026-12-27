import "server-only";

import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { hasSessionCookie } from "@/features/auth/server/session/cookies/sessionCookie";
import type { Session } from "@/features/auth/shared/core/authClient.ts";
import {
  buildLogInUrl,
  isAuthRoutePath,
} from "@/features/auth/shared/core/authRoutes.ts";
import { safeRedirectPath } from "@/features/auth/shared/flows/safeRedirect.ts";

import { getSessionByHeaders } from "./getSessionByHeaders";

const DYNAMIC_SERVER_USAGE = "DYNAMIC_SERVER_USAGE";

function isDynamicServerUsage(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { digest?: string | undefined }).digest === DYNAMIC_SERVER_USAGE
  );
}

function isExpectedPrerenderError(error: unknown): boolean {
  return (
    isDynamicServerUsage(error) ||
    (error instanceof Error &&
      (error.message.includes("prerender") ||
        error.message.includes("HANGING_PROMISE_REJECTION")))
  );
}

function nullOnSessionError(error: unknown, label: string): null {
  if (!isExpectedPrerenderError(error)) console.error(label, error);
  return null;
}

const _getServerSession = async (): Promise<Session | null> => {
  try {
    return await getSessionByHeaders(await headers());
  } catch (error) {
    return nullOnSessionError(error, "Error fetching server session:");
  }
};

export const getServerSession = cache(_getServerSession);

export async function getSessionIfCookie(): Promise<Session | null> {
  try {
    const cookieStore = await cookies();
    if (!hasSessionCookie(cookieStore)) {
      return null;
    }
    return getServerSession();
  } catch (error) {
    return nullOnSessionError(
      error,
      "Error fetching server session (cookie check):",
    );
  }
}

export async function requireSession(): Promise<Session> {
  const session = await getServerSession();
  if (session) return session;

  const rawPath = (await headers()).get("x-pathname") ?? "/";
  const returnTo = safeRedirectPath(rawPath);
  redirect(
    returnTo && !isAuthRoutePath(returnTo)
      ? buildLogInUrl({ returnTo })
      : buildLogInUrl(),
  );
}
