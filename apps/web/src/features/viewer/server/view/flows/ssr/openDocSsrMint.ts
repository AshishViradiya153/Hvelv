import "server-only";

/** SSR minting creates a View row: only for a real underway request — never bots, prefetch,
 * or header-less probes (phantom analytics). */
export function shouldMintOpenDocSsrView(opts: {
  isBot: boolean;
  userAgent?: string | null | undefined;
  isPrefetch?: boolean | undefined;
}): boolean {
  if (opts.isBot || opts.isPrefetch) return false;
  return Boolean(opts.userAgent?.trim());
}

/** Next.js RSC prefetch + Fetch-Metadata prefetch markers. */
export function isPrefetchRequest(headers: Headers): boolean {
  if (headers.get("next-router-prefetch") === "1") return true;
  const purpose =
    headers.get("sec-purpose")?.toLowerCase() ??
    headers.get("purpose")?.toLowerCase() ??
    "";
  return purpose.includes("prefetch");
}
