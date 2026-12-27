export function documentIdFromUrl(url: string): string | null {
  try {
    const query = new URL(url, "http://local.invalid").searchParams.get(
      "documentId",
    );
    return query?.trim() || null;
  } catch {
    return null;
  }
}
