import "server-only";

import type { NextResponse } from "next/server";
import { safeDestr } from "destr";
import { z } from "zod";

import {
  dataroomIdSchema,
  linkIdSchema,
  organizationIdSchema,
  sessionIdSchema,
} from "@hvelv/shared/lib/ids";

import { newId } from "@/features/auth";
import { setHttpOnlyCookie } from "@/lib/api/httpOnlyCookie";
import { createRedisSessionStore } from "@/lib/redisSession";

export interface DataroomSession {
  sessionId: string;
  linkId: string;
  dataRoomId: string;
  email?: string | undefined;
  ipAddress: string;
  viewerId?: string | undefined;
  viewerName?: string | undefined;
  /** The room view (DATAROOM_VIEW) of this visit, never a document view. */
  viewId?: string | undefined;
  organizationId: string;
  policyHash?: string | undefined;
  createdAt: string;
  expiresAt: string;
}

const dataroomSessionSchema = z.object({
  sessionId: sessionIdSchema,
  linkId: linkIdSchema,
  dataRoomId: dataroomIdSchema,
  email: z.string().min(1).optional(),
  ipAddress: z.string().min(1),
  viewerId: z.string().min(1).optional(),
  viewerName: z.string().min(1).optional(),
  viewId: z.string().min(1).optional(),
  organizationId: organizationIdSchema,
  policyHash: z.string().min(1).optional(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
});

/** Redis may return a JSON string or an auto-parsed object; validate either. */
function parseDataroomSession(raw: unknown): DataroomSession | null {
  let candidate: unknown = raw;
  if (typeof raw === "string") {
    try {
      candidate = safeDestr(raw);
    } catch {
      return null;
    }
  }

  const parsed = dataroomSessionSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

const SESSION_PREFIX = "dataroom-session:";
export const SESSION_TTL_SECONDS = 120 * 60;
export const DATAROOM_SESSION_COOKIE = "hvelv_dataroom_session";

const store = createRedisSessionStore<DataroomSession>({
  label: "dataroom",
  prefix: SESSION_PREFIX,
  ttlSeconds: SESSION_TTL_SECONDS,
  parse: parseDataroomSession,
  newSessionId: () => newId("session"),
});

export async function createDataroomSession(opts: {
  linkId: string;
  dataRoomId: string;
  ipAddress: string;
  organizationId: string;
  email?: string | undefined;
  viewerId?: string | undefined;
  viewerName?: string | undefined;
  viewId?: string | undefined;
  policyHash: string;
}): Promise<string | null> {
  const {
    linkId,
    dataRoomId,
    ipAddress,
    organizationId,
    email,
    viewerId,
    viewerName,
    viewId,
    policyHash,
  } = opts;

  // One session per visitor email and link; never matched by IP (shared via NAT).
  const existing = email?.trim()
    ? await getDataroomSessionByEmail(linkId, email.trim(), dataRoomId)
    : null;
  if (existing) {
    await store.remove(existing.sessionId);
  }

  return store.create((meta) => ({
    sessionId: meta.sessionId,
    linkId,
    dataRoomId,
    email: email?.trim() || undefined,
    ipAddress,
    viewerId,
    viewerName: viewerName?.trim() || undefined,
    viewId,
    organizationId,
    policyHash,
    createdAt: meta.createdAt,
    expiresAt: meta.expiresAt,
  }));
}

export async function getDataroomSession(
  sessionId: string,
): Promise<DataroomSession | null> {
  return store.get(sessionId);
}

/** Sliding renewal for in-flight uploads; returns live expiresAt or null. */
export async function touchDataroomSession(
  sessionId: string,
  expectedLinkId?: string | undefined,
): Promise<string | null> {
  return store.touch(sessionId, expectedLinkId);
}

async function getDataroomSessionByEmail(
  linkId: string,
  email: string,
  dataRoomId?: string,
): Promise<DataroomSession | null> {
  const session = await store.getByEmail(linkId, email);
  // Security: the session must belong to the requested dataroom.
  if (session && dataRoomId && session.dataRoomId !== dataRoomId) {
    console.warn(
      `[dataroom-session] Session dataRoomId mismatch: expected ${dataRoomId}, got ${session.dataRoomId}`,
    );
    return null;
  }
  return session;
}

export async function updateDataroomSession(opts: {
  sessionId: string;
  viewId?: string | undefined;
  viewerId?: string | undefined;
  viewerName?: string | undefined;
}): Promise<boolean> {
  const { sessionId, viewId, viewerId, viewerName } = opts;
  return store.update(sessionId, (session) => ({
    ...session,
    // Undefined means "unchanged": an absent viewer must not erase the
    // identity the session already carries.
    ...(viewId !== undefined ? { viewId } : {}),
    ...(viewerId !== undefined ? { viewerId } : {}),
    ...(viewerName !== undefined
      ? { viewerName: viewerName.trim() || session.viewerName }
      : {}),
  }));
}

export function setDataroomSessionCookie(
  response: NextResponse,
  sessionId: string,
  maxAgeSeconds: number,
  opts?: { partitioned?: boolean | undefined },
): void {
  setHttpOnlyCookie(
    response,
    DATAROOM_SESSION_COOKIE,
    sessionId,
    maxAgeSeconds,
    opts,
  );
}
