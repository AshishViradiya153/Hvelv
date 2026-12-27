"use client";

const VIEW_AUTH_QUERY_KEYS = [
  "invite",
  "email",
  "inviteLocked",
  "firstName",
  "handoff",
  "t",
] as const;

export function stripViewAuthParams(): boolean {
  if (typeof window === "undefined") return false;
  const url = new URL(window.location.href);
  let changed = false;
  for (const key of VIEW_AUTH_QUERY_KEYS) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }
  if (!changed) return false;
  const next = url.pathname + url.search + url.hash;
  window.history.replaceState(null, "", next);
  return true;
}
