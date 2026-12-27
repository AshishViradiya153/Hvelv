/** Swap a stale `assetToken` query value and bust caches after remint. */
export function refreshAssetUrl(url: string, assetToken: string): string {
  try {
    const absolute = url.startsWith("http://") || url.startsWith("https://");
    const parsed = new URL(
      url,
      typeof window !== "undefined"
        ? window.location.origin
        : "http://local.invalid",
    );
    if (parsed.searchParams.has("assetToken")) {
      parsed.searchParams.set("assetToken", assetToken);
    }
    parsed.searchParams.set("_at", String(Date.now()));
    if (absolute) return parsed.toString();
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return url;
  }
}
