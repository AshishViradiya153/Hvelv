/** In-memory analytics proof for SSR views (RSC cannot set the HttpOnly cookie). */
const proofsByViewId = new Map<string, string>();

const MAX_PROOFS = 50;

export function rememberAnalyticsProof(
  viewId: string | null | undefined,
  proof: string | null | undefined,
): void {
  // Module state is shared across requests on the server - client only.
  if (typeof window === "undefined") return;
  if (!viewId || !proof) return;
  if (!proofsByViewId.has(viewId) && proofsByViewId.size >= MAX_PROOFS) {
    const oldest = proofsByViewId.keys().next();
    if (!oldest.done) proofsByViewId.delete(oldest.value);
  }
  proofsByViewId.set(viewId, proof);
}

export function analyticsProofFor(
  viewId: string | null | undefined,
): string | undefined {
  if (!viewId) return undefined;
  return proofsByViewId.get(viewId);
}
