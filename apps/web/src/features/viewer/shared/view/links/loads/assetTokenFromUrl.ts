export function assetTokenFromUrl(url: string): string | null {
  try {
    const parsed = new URL(
      url,
      typeof window === "undefined"
        ? "http://local.invalid"
        : window.location.origin,
    );
    return parsed.searchParams.get("assetToken");
  } catch {
    return null;
  }
}
