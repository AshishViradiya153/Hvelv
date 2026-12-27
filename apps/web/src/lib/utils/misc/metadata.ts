import type { Metadata } from "next";

import {
  PRODUCT_META,
  productImageUrl,
  PUBLIC_APP_URL,
} from "@hvelv/shared/lib/brand";
import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { localeToOgLocale } from "@hvelv/shared/lib/i18n/localeToHtmlLang";

/** Only http(s) and root-relative URLs may become og targets; other schemes are refused. */
function ensureAbsoluteUrl(
  url: string | null | undefined,
  baseUrl: string,
): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return null;
  }

  return `${baseUrl}${trimmed.startsWith("/") ? trimmed : `/${trimmed}`}`;
}

function imageMimeType(url: string): string | undefined {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    if (pathname.endsWith(".png")) return "image/png";
    if (pathname.endsWith(".jpg") || pathname.endsWith(".jpeg")) {
      return "image/jpeg";
    }
    if (pathname.endsWith(".webp")) return "image/webp";
    if (pathname.endsWith(".gif")) return "image/gif";
  } catch {
    return undefined;
  }
  return undefined;
}

export type SocialPlayer = {
  url: string;
  width?: number | undefined;
  height?: number | undefined;
  stream?: string | undefined;
  type?: string | undefined;
};

/** Never throws: a malformed runtime config falls back to the product URL. */
function resolveMetadataBase(baseUrl: string): URL {
  try {
    return new URL(baseUrl);
  } catch {
    try {
      return new URL(PRODUCT_META.url);
    } catch {
      return new URL("https://hvelv.io");
    }
  }
}

export function constructMetadata({
  title,
  fullTitle,
  description = PRODUCT_META.description,
  image = productImageUrl(),
  imageWidth,
  imageHeight,
  player,
  siteName,
  twitterCreator,
  oembedUrl,
  icons,
  url,
  noIndex = false,
  locale,
}: {
  title?: string | undefined;
  fullTitle?: string | undefined;
  description?: string | undefined;
  image?: string | null | undefined;
  /** Real pixel dimensions; omit when unknown — never fabricated. */
  imageWidth?: number | undefined;
  imageHeight?: number | undefined;
  /** Rich player (twitter:player / og:video), e.g. the embed viewer URL. */
  player?: SocialPlayer | undefined;
  siteName?: string | undefined;
  /** Pass null to omit twitter:creator entirely (white-label links). */
  twitterCreator?: string | null | undefined;
  oembedUrl?: string | undefined;
  icons?: Metadata["icons"] | undefined;
  url?: string | undefined;
  noIndex?: boolean | undefined;
  locale?: AppLocale | undefined;
} = {}): Metadata {
  const baseUrl = PUBLIC_APP_URL;
  const metadataBase = resolveMetadataBase(baseUrl);
  const resolvedBaseUrl = metadataBase.href.replace(/\/$/, "");

  const finalImage = image
    ? ensureAbsoluteUrl(image, resolvedBaseUrl) || productImageUrl()
    : null;

  // Default icons - keep in sync with RealFaviconGenerator assets in app/ + public/
  const defaultIcons: Metadata["icons"] = {
    icon: [
      { url: "/favicon.ico" },
      {
        url: "/favicon-16x16.png",
        sizes: "16x16",
        type: "image/png",
      },
      {
        url: "/favicon-32x32.png",
        sizes: "32x32",
        type: "image/png",
      },
    ],
    shortcut: "/favicon-16x16.png",
    apple: [
      {
        url: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
    other: [
      {
        rel: "android-chrome-192x192",
        url: "/web-app-manifest-192x192.png",
      },
      {
        rel: "android-chrome-512x512",
        url: "/web-app-manifest-512x512.png",
      },
    ],
  };

  // Dims only when known: the product image is verified 1200x630, uploaded
  // meta images are normalized to that size and pass dims explicitly.
  const isProductImage =
    finalImage !== null && finalImage === productImageUrl();
  const resolvedWidth = imageWidth ?? (isProductImage ? 1200 : undefined);
  const resolvedHeight = imageHeight ?? (isProductImage ? 630 : undefined);
  const hasDims =
    typeof resolvedWidth === "number" &&
    resolvedWidth > 0 &&
    typeof resolvedHeight === "number" &&
    resolvedHeight > 0;

  const imageAlt = title || PRODUCT_META.title;
  const ogImage = finalImage
    ? {
        url: finalImage,
        ...(hasDims ? { width: resolvedWidth, height: resolvedHeight } : {}),
        ...(imageMimeType(finalImage)
          ? { type: imageMimeType(finalImage) }
          : {}),
        alt: imageAlt,
      }
    : undefined;

  const absolutePlayerUrl = player
    ? ensureAbsoluteUrl(player.url, resolvedBaseUrl)
    : null;
  const playerMeta = absolutePlayerUrl
    ? {
        url: absolutePlayerUrl,
        ...(player?.width ? { width: player.width } : {}),
        ...(player?.height ? { height: player.height } : {}),
        ...(player?.stream ? { stream: player.stream } : {}),
      }
    : null;
  const resolvedTwitterCreator =
    twitterCreator !== undefined
      ? twitterCreator
      : PRODUCT_META.twitter.creator;
  const absoluteOembedUrl = oembedUrl
    ? ensureAbsoluteUrl(oembedUrl, resolvedBaseUrl)
    : null;

  const absoluteTitle =
    fullTitle || (title ? `${title} | ${PRODUCT_META.siteName}` : undefined);
  const resolvedTitle = absoluteTitle || PRODUCT_META.title;

  return {
    title: fullTitle
      ? { absolute: fullTitle }
      : title
        ? title
        : {
            default: PRODUCT_META.title,
            template: `%s | ${PRODUCT_META.siteName}`,
          },
    description,
    keywords: PRODUCT_META.keywords,
    authors: PRODUCT_META.authors,
    creator: PRODUCT_META.creator,
    publisher: PRODUCT_META.publisher,

    openGraph: {
      title: resolvedTitle || PRODUCT_META.title,
      description,
      siteName: siteName?.trim() ? siteName.trim() : PRODUCT_META.siteName,
      type: playerMeta ? "video.other" : "website",
      locale: locale ? localeToOgLocale(locale) : PRODUCT_META.locale,

      ...(ogImage && {
        images: ogImage,
      }),

      ...(url && {
        url,
      }),

      ...(playerMeta && {
        videos: [
          {
            url: playerMeta.url,
            ...(player?.width ? { width: player.width } : {}),
            ...(player?.height ? { height: player.height } : {}),
            ...(player?.type ? { type: player.type } : {}),
          },
        ],
      }),
    },

    twitter: {
      card: playerMeta ? "player" : "summary_large_image",
      title: resolvedTitle || PRODUCT_META.title,
      description,

      ...(finalImage && {
        images: [
          {
            url: finalImage,
            alt: imageAlt,
            ...(ogImage?.width ? { width: ogImage.width } : {}),
            ...(ogImage?.height ? { height: ogImage.height } : {}),
            ...(ogImage?.type ? { type: ogImage.type } : {}),
          },
        ],
      }),

      ...(playerMeta && {
        player: playerMeta,
      }),

      ...(resolvedTwitterCreator && {
        creator: resolvedTwitterCreator,
      }),
    },

    icons: icons || defaultIcons,

    metadataBase,

    ...((url || absoluteOembedUrl) && {
      alternates: {
        ...(url ? { canonical: url } : {}),
        ...(absoluteOembedUrl
          ? {
              types: {
                "application/json+oembed": absoluteOembedUrl,
              },
            }
          : {}),
      },
    }),

    ...(noIndex
      ? {
          robots: {
            index: false,
            follow: false,
          },
        }
      : {
          robots: {
            index: true,
            follow: true,
            googleBot: {
              index: true,
              follow: true,
              "max-video-preview": -1,
              "max-image-preview": "large",
              "max-snippet": -1,
            },
          },
        }),
  };
}
