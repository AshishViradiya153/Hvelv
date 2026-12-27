"use client";

const syncedProofs = new Set<string>();
/** Cap the set: one entry per view would otherwise grow for the SPA lifetime. */
const MAX_SYNCED_PROOFS = 50;

/** Persist SSR-minted hv_ap via Route Handler (RSC often cannot Set-Cookie). */
export function syncAnalyticsProofCookie(
  proof: string | null | undefined,
): void {
  if (typeof window === "undefined") return;
  if (!proof || syncedProofs.has(proof)) return;
  syncedProofs.add(proof);
  while (syncedProofs.size > MAX_SYNCED_PROOFS) {
    const oldest = syncedProofs.values().next().value;
    if (oldest === undefined) break;
    syncedProofs.delete(oldest);
  }

  void fetch("/api/view/analytics-proof", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ proof }),
    keepalive: true,
  })
    .then((response) => {
      if (!response.ok) syncedProofs.delete(proof);
    })
    .catch(() => {
      syncedProofs.delete(proof);
    });
}
