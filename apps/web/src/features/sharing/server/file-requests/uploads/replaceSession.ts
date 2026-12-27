import "server-only";

/** Session viewer for replace finish - never trust TUS meta. */
export function replaceSessionViewer(opts: {
  sessionViewerId: string | null | undefined;
  pendingViewerId?: string | null | undefined;
}):
  | { ok: true; viewerId: string }
  | { ok: false; status: 401 | 403; code: string; message: string } {
  const sessionId = opts.sessionViewerId?.trim() || null;
  if (!sessionId) {
    return {
      ok: false,
      status: 401,
      code: "unauthorized",
      message: "Open this collect link and verify your email before uploading.",
    };
  }

  const pendingId = opts.pendingViewerId?.trim() || null;
  if (pendingId && pendingId !== sessionId) {
    return {
      ok: false,
      status: 403,
      code: "session_mismatch",
      message: "Your session changed during upload. Please try again.",
    };
  }

  return { ok: true, viewerId: sessionId };
}
