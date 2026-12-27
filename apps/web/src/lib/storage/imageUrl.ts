import {
  hostedImageHost,
  IMAGE_PROXY_HOSTS,
  isHostedImageUrl,
} from "./hostedImageUrl";

const PUBLIC_DIRECT_IMAGE_HOSTS = ["lh3.googleusercontent.com"] as const;

function isPublicDirectImageUrl(value: string): boolean {
  try {
    const { protocol, hostname } = new URL(value);
    if (protocol !== "https:") return false;
    return PUBLIC_DIRECT_IMAGE_HOSTS.some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
    );
  } catch {
    return false;
  }
}

/** Write-path gate for stored meta images: only https URLs on the hosted bucket or
 * proxy allowlist can become a working og:image. */
export function isServeableStoredImageUrl(
  value: string | null | undefined,
): boolean {
  if (!value?.trim()) return false;
  const trimmed = value.trim();
  if (isHostedImageUrl(trimmed)) return true;
  try {
    const { protocol, hostname } = new URL(trimmed);
    if (protocol !== "https:") return false;
    if (hostname === hostedImageHost()) return true;
    return (IMAGE_PROXY_HOSTS as readonly string[]).includes(hostname);
  } catch {
    return false;
  }
}

/** Display URL: public R2 / allowlisted public hosts as-is; other http(s) via `/api/image`. */
export function getImageUrl(
  imagePath: string | null | undefined,
  options?: {
    skipCache?: boolean | undefined;
  },
): string | null {
  if (!imagePath?.trim()) {
    return null;
  }

  const trimmedPath = imagePath.trim();

  if (trimmedPath.startsWith("data:")) {
    return trimmedPath;
  }

  if (trimmedPath.startsWith("http://") || trimmedPath.startsWith("https://")) {
    if (
      options?.skipCache ||
      isHostedImageUrl(trimmedPath) ||
      isPublicDirectImageUrl(trimmedPath)
    ) {
      return trimmedPath;
    }

    const encodedUrl = encodeURIComponent(trimmedPath);
    return `/api/image?url=${encodedUrl}`;
  }

  return null;
}
