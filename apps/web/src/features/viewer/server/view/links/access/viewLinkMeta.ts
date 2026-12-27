import "server-only";

import { cache } from "react";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";

import { PRODUCT_META, productImageUrl } from "@hvelv/shared/lib/brand";

import { getEffectiveMetaTags } from "@/features/links";
import { inferViewerKind } from "@/features/viewer/components/app/chrome/nav/viewerKind";
import {
  getLinkData,
  getLinkDataByDomainAndKey,
  loadEmbedViewLinkData,
  type LinkContext,
} from "@/lib/actions/linkData";
import { getAppUrl } from "@/lib/env/envAccessors";
import { getServerLinguiCatalog } from "@/lib/i18n/serverLingui";
import { getImageUrl, isServeableStoredImageUrl } from "@/lib/storage/imageUrl";
import {
  SOCIAL_CARD_HEIGHT,
  SOCIAL_CARD_WIDTH,
} from "@/lib/utils/file/prepareImage";
import { constructMetadata } from "@/lib/utils/misc/metadata";
import { embedUrlFromCanonical } from "@/lib/utils/oembed";

type LinkMeta = {
  enableCustomMetaTag: boolean | null;
  metaTitle: string | null;
  metaDescription: string | null;
  metaImage: string | null;
  metaFavicon: string | null;
};

export const loadViewLinkData = cache(
  async (slugOrId: string): Promise<LinkContext> => {
    const headersList = await headers();
    const cookieStore = await cookies();
    return getLinkData(slugOrId, {
      headers: headersList,
      cookieStore,
    });
  },
);

export const loadEmbedLinkData = cache(
  async (slugOrId: string): Promise<LinkContext> => {
    const headersList = await headers();
    const cookieStore = await cookies();
    return loadEmbedViewLinkData(slugOrId, {
      headers: headersList,
      cookieStore,
    });
  },
);

function metaFromLink(link: NonNullable<LinkContext["link"]>): LinkMeta {
  return {
    enableCustomMetaTag: link.enableCustomMetaTag,
    metaTitle: link.metaTitle,
    metaDescription: link.metaDescription,
    metaImage: link.metaImage,
    metaFavicon: link.metaFavicon,
  };
}

function oembedUrlFromCanonical(canonicalUrl: string): string | undefined {
  try {
    const url = new URL(canonicalUrl);
    return `${url.origin}/api/oembed?url=${encodeURIComponent(canonicalUrl)}`;
  } catch {
    return undefined;
  }
}

export async function viewMetadataFromLink(
  data: LinkContext,
  canonicalUrl: string,
): Promise<Metadata> {
  if (!data.link) {
    return constructMetadata({
      url: canonicalUrl || getAppUrl(),
      noIndex: true,
    });
  }
  return buildLinkMeta({
    meta: metaFromLink(data.link),
    canonicalUrl,
    organizationName: data.organization?.name ?? null,
    isCustomDomain: Boolean(data.link.domain),
    document: data.link.document ?? null,
  });
}

export const loadViewLinkDataByDomainKey = cache(
  async (
    normalizedDomain: string,
    decodedKey: string,
  ): Promise<LinkContext> => {
    const headersList = await headers();
    const cookieStore = await cookies();
    return getLinkDataByDomainAndKey(normalizedDomain, decodedKey, {
      headers: headersList,
      cookieStore,
    });
  },
);

async function buildLinkMeta(opts: {
  meta: LinkMeta;
  canonicalUrl: string;
  organizationName: string | null;
  isCustomDomain: boolean;
  document: NonNullable<LinkContext["link"]>["document"];
}): Promise<Metadata> {
  const { meta, canonicalUrl, organizationName, isCustomDomain, document } =
    opts;

  const customTitle =
    meta.enableCustomMetaTag && typeof meta.metaTitle === "string"
      ? meta.metaTitle.trim()
      : "";
  const customDescription =
    meta.enableCustomMetaTag && typeof meta.metaDescription === "string"
      ? meta.metaDescription.trim()
      : "";

  const metaTags = getEffectiveMetaTags({
    enableCustomMetaTag: meta.enableCustomMetaTag,
    metaTitle: meta.metaTitle,
    metaDescription: meta.metaDescription,
    metaImage: meta.metaImage,
    metaFavicon: meta.metaFavicon,
  });

  const resolvedTitle = customTitle || metaTags.title;
  const resolvedDescription = customDescription || metaTags.description;

  const customIcons = metaTags.favicon
    ? (() => {
        const faviconUrl = getImageUrl(metaTags.favicon);
        if (!faviconUrl) return undefined;

        const faviconLower = faviconUrl.toLowerCase();
        let iconType: "image/x-icon" | "image/png" | "image/svg+xml" =
          "image/png";
        if (faviconLower.endsWith(".ico")) {
          iconType = "image/x-icon";
        } else if (faviconLower.endsWith(".svg")) {
          iconType = "image/svg+xml";
        } else if (faviconLower.endsWith(".png")) {
          iconType = "image/png";
        }

        const icons: Metadata["icons"] = [
          { rel: "icon", type: iconType, url: faviconUrl },
        ];

        if (iconType === "image/png" || iconType === "image/svg+xml") {
          icons.push({ rel: "apple-touch-icon", url: faviconUrl });
        }

        return icons;
      })()
    : undefined;

  // Product fallback stays a direct URL (its true 1200x630 dims are emitted
  // by constructMetadata); custom images go through the serveable pipeline.
  const isProductImage = metaTags.image === productImageUrl();
  const imageUrl = isProductImage
    ? metaTags.image
    : getImageUrl(metaTags.image);
  // Uploaded meta images are normalized to SOCIAL_CARD_* at ingest; only
  // claim those dims for serveable stored URLs.
  const hasSocialDims =
    !isProductImage &&
    isServeableStoredImageUrl(metaTags.image) &&
    meta.enableCustomMetaTag === true;

  const { locale } = await getServerLinguiCatalog().catch(() => ({
    locale: undefined,
  }));

  const embedUrl = embedUrlFromCanonical(canonicalUrl);
  const isVideo = inferViewerKind(document) === "video";

  return constructMetadata({
    title: resolvedTitle,
    fullTitle: resolvedTitle,
    description: resolvedDescription,
    image: imageUrl || undefined,
    ...(hasSocialDims
      ? { imageWidth: SOCIAL_CARD_WIDTH, imageHeight: SOCIAL_CARD_HEIGHT }
      : {}),
    ...(isVideo ? { player: { url: embedUrl, width: 1280, height: 720 } } : {}),
    // White-label: the org's own name is the site; never leak ours or a
    // personal creator handle onto a customer's domain.
    ...(isCustomDomain
      ? {
          siteName: organizationName ?? undefined,
          twitterCreator: null,
        }
      : {}),
    oembedUrl: oembedUrlFromCanonical(canonicalUrl),
    icons: customIcons,
    url: canonicalUrl || PRODUCT_META.url,
    locale,
    noIndex: true,
  });
}
