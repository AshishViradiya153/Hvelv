import "server-only";

import type { NextResponse } from "next/server";
import { safeDestr } from "destr";
import { z } from "zod";

import {
  linkIdSchema,
  organizationIdSchema,
  sessionIdSchema,
} from "@hvelv/shared/lib/ids";

import { newId } from "@/features/auth";
import { setHttpOnlyCookie } from "@/lib/api/httpOnlyCookie";
import { viewerCookieMaxAge } from "@/lib/api/viewerCookie";
import { createRedisSessionStore } from "@/lib/redisSession";

export interface CollectSession {
  sessionId: string;
  linkId: string;
  email?: string | undefined;
  ipAddress: string;
  viewerId?: string | undefined;
  viewId?: string | undefined;
  organizationId: string;
  policyHash?: string | undefined;
  createdAt: string;
  expiresAt: string;
}

const collectSessionSchema = z.object({
  sessionId: sessionIdSchema,
  linkId: linkIdSchema,
  email: z.string().min(1).optional(),
  ipAddress: z.string().min(1),
  viewerId: z.string().min(1).optional(),
  viewId: z.string().min(1).optional(),
  organizationId: organizationIdSchema,
  policyHash: z.string().min(1).optional(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
});

/** Redis may return a JSON string or an auto-parsed object; validate either. */
function parseCollectSession(raw: unknown): CollectSession | null {
  let candidate: unknown = raw;
  if (typeof raw === "string") {
    try {
      candidate = safeDestr(raw);
    } catch {
      return null;
    }
  }

  const parsed = collectSessionSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

export const COLLECT_SESSION_COOKIE = "hvelv_collect_session";

const SESSION_PREFIX = "collect-session:";
const SESSION_EXPIRY_SECONDS = 60 * 60;

const store = createRedisSessionStore<CollectSession>({
  label: "collect",
  prefix: SESSION_PREFIX,
  ttlSeconds: SESSION_EXPIRY_SECONDS,
  parse: parseCollectSession,
  newSessionId: () => newId("session"),
});

export async function createCollectSession(opts: {
  linkId: string;
  ipAddress: string;
  organizationId: string;
  email?: string | undefined;
  viewerId?: string | undefined;
  viewId?: string | undefined;
  policyHash: string;
}): Promise<string | null> {
  const {
    linkId,
    ipAddress,
    organizationId,
    email,
    viewerId,
    viewId,
    policyHash,
  } = opts;
  if (!viewId) {
    console.warn(
      "Cannot create collect session without viewId - view must be created first",
    );
    return null;
  }

  const existing = email?.trim()
    ? await store.getByEmail(linkId, email.trim())
    : null;
  if (existing) {
    await store.remove(existing.sessionId);
  }

  return store.create((meta) => ({
    sessionId: meta.sessionId,
    linkId,
    email: email?.trim() || undefined,
    ipAddress,
    viewerId,
    viewId,
    organizationId,
    policyHash,
    createdAt: meta.createdAt,
    expiresAt: meta.expiresAt,
  }));
}

export async function getCollectSession(
  sessionId: string,
): Promise<CollectSession | null> {
  return store.get(sessionId);
}

export async function touchCollectSession(
  sessionId: string,
  expectedLinkId?: string | undefined,
): Promise<string | null> {
  return store.touch(sessionId, expectedLinkId);
}

export async function updateCollectSession(
  sessionId: string,
  updates: Partial<
    Pick<CollectSession, "viewId" | "viewerId" | "email" | "policyHash">
  >,
): Promise<boolean> {
  return store.update(sessionId, (session) => ({
    ...session,
    ...(updates.viewId !== undefined ? { viewId: updates.viewId } : {}),
    ...(updates.viewerId !== undefined ? { viewerId: updates.viewerId } : {}),
    ...(updates.policyHash !== undefined
      ? { policyHash: updates.policyHash }
      : {}),
    email: updates.email?.trim() || session.email,
  }));
}

export function setCollectSessionCookie(
  response: NextResponse,
  session:
    Pick<CollectSession, "sessionId" | "expiresAt"> | { sessionId: string },
  opts?: { partitioned?: boolean | undefined },
): void {
  const remainingSeconds =
    "expiresAt" in session && session.expiresAt
      ? viewerCookieMaxAge(session)
      : SESSION_EXPIRY_SECONDS;

  setHttpOnlyCookie(
    response,
    COLLECT_SESSION_COOKIE,
    session.sessionId,
    remainingSeconds > 0 ? remainingSeconds : 0,
    opts,
  );
}
