/** Booking link used by every "Contact us" / "Book a call" call to action. */
export const HVELV_BOOKING_URL = "https://cal.com/ashish-from-hvelv/30min";

export const PRODUCT_META = {
  name: "Hvelv",
  tagline: "Open-source secure document & dataroom sharing with analytics",
  title: "Hvelv - Secure document & dataroom sharing with analytics",
  description:
    "Share documents securely with real-time engagement analytics and professional data rooms. Built for fundraising, M&A, and sales.",
  shortDescription:
    "Secure document & dataroom sharing with real-time analytics.",
  image: "/og.png", // Relative; resolve via productImageUrl()
  favicon: "/favicon.ico",
  siteName: "Hvelv",
  url: "https://app.hvelv.io",
  keywords: [
    "document sharing",
    "data room",
    "virtual data room",
    "open source data room",
    "secure file sharing",
    "fundraising data room",
    "M&A data room",
    "pitch deck sharing",
    "investor data room",
    "document analytics",
    "startup fundraising",
    "Hvelv",
    "secure document sharing",
  ] as string[],
  authors: [{ name: "Hvelv" }] as Array<{ name: string }>,
  creator: "Hvelv",
  publisher: "Hvelv",
  twitter: {
    creator: "@arv153",
  },
  locale: "en_US",
} as const;

function productBaseUrl(): string {
  return PUBLIC_APP_URL;
}

export function productImageUrl(): string {
  return `${productBaseUrl()}${PRODUCT_META.image}`;
}

export function productFaviconUrl(): string {
  return `${productBaseUrl()}${PRODUCT_META.favicon}`;
}

/** Public app and marketing base URLs (`NEXT_PUBLIC_*_URL` override in env). */

export const PUBLIC_LANDING_URL =
  process.env["NEXT_PUBLIC_LANDING_URL"] || "https://www.hvelv.io";

export const PUBLIC_APP_URL = (
  process.env["NEXT_PUBLIC_APP_URL"] || PRODUCT_META.url
).replace(/\/+$/, "");

export function publicAppHostname(): string {
  try {
    return new URL(PUBLIC_APP_URL).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "app.hvelv.io";
  }
}

function publicLandingUrl(path: string): string {
  const base = PUBLIC_LANDING_URL.replace(/\/$/, "");
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalized}`;
}

export const PUBLIC_CONTACT_URL = publicLandingUrl("/contact");

export const PUBLIC_TERMS_URL = publicLandingUrl("/legal/terms");

export const PUBLIC_PRIVACY_URL = publicLandingUrl("/legal/privacy");

export const MULTI_REGION_HOSTING_URL = publicLandingUrl(
  "/blog/multi-region-document-hosting",
);
