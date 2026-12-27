import type { Link } from "@/features/links/hooks/useLinks";
import {
  buildEmbedLinkUrl,
  buildViewerLinkUrl,
} from "@/features/links/shared/viewerUrl.ts";
import { getAppOrigin } from "@/lib/env/envAccessors";

export const APP_BASE_URL = getAppOrigin();

export function resolveLinkUrl(link: Link): string {
  return buildViewerLinkUrl(
    {
      id: link.id,
      key: link.key,
      domainSlug: link.domain?.slug ?? null,
    },
    APP_BASE_URL,
  );
}

export function resolveEmbedUrl(link: Link): string {
  return buildEmbedLinkUrl(
    {
      id: link.id,
      key: link.key,
      domainSlug: link.domain?.slug ?? null,
    },
    APP_BASE_URL,
  );
}
