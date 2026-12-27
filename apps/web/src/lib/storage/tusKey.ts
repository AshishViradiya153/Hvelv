export const TUS_DASHBOARD_PATH = "/api/upload/tus";

export function tusFileRequestPath(linkId: string): string {
  return `/api/file-request/${linkId}/tus`;
}

/** Web-standard primitives only so browser and route handlers share one implementation. */
export function encodeTusId(key: string): string {
  const bytes = new TextEncoder().encode(key);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Decodes a TUS URL id back into its S3 object key. Null when undecodable. */
export function decodeTusId(encoded: string): string | null {
  try {
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes) || null;
  } catch {
    return null;
  }
}

/** The encoded id segment of a TUS URL, before decoding. */
export function tusIdFromUrl(url: string, basePath: string): string | null {
  const prefix = `${basePath}/`;
  const start = url.indexOf(prefix);
  if (start === -1) return null;
  return url.slice(start + prefix.length).split(/[?#]/)[0] || null;
}
