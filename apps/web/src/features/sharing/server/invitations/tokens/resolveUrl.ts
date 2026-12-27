import "server-only";

import { buildViewerLinkUrl } from "@/features/links";
import { getAppOrigin } from "@/lib/env/envAccessors";

const APP_BASE_URL = getAppOrigin();

export interface LinkUrlParts {
  id: string;
  key: string | null;
  domain: { slug: string } | null;
}

export function resolveLinkBaseUrl(link: LinkUrlParts): string {
  return buildViewerLinkUrl(
    {
      id: link.id,
      key: link.key,
      domainSlug: link.domain?.slug ?? null,
    },
    APP_BASE_URL,
  );
}
