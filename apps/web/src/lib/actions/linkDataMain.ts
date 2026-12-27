import { eq } from "@hvelv/db";
import { normalizeDomain } from "@hvelv/shared/lib/domain";

import { validateLinkStatus } from "@/features/links/server/status/linkStatus";
import { decodeKey, isRegistrableDomain } from "@/lib/utils/customDomainUtils";
import { shouldResolveByDomain, trustedEmbedHost } from "@/lib/utils/embedHost";

import {
  loadLinkByDomainKey,
  loadLinkPayloadForRequest,
  resolveLinkContext,
  toUnavailable,
} from "./linkDataPayload";
import { findLink, mapLink, type LinkContext } from "./linkDataShared";

// Fresh status probe: cached row fields freeze at cache-fill, so only a
// fresh read catches revocations whose invalidation failed.
async function freshLinkVerdict(linkId: string) {
  const row = await findLink((t) => eq(t.id, linkId));
  if (!row) return { isValid: false as const, reason: "inactive" as const };
  return validateLinkStatus(mapLink(row));
}

export async function getLinkDataByDomainAndKey(
  domainSlug: string,
  key: string,
  request?: {
    headers: Headers;
    cookieStore: Awaited<ReturnType<typeof import("next/headers").cookies>>;
  },
): Promise<LinkContext> {
  try {
    const normalizedDomain = normalizeDomain(domainSlug);

    let decodedKey: string;
    try {
      decodedKey = key ? decodeURIComponent(key) : "";
    } catch {
      decodedKey = key || "";
    }

    const payload = await loadLinkByDomainKey(normalizedDomain, decodedKey);

    if (
      payload.status === "domain_missing" ||
      payload.status === "link_missing"
    ) {
      return {
        link: null,
        redirectUrl: payload.redirectUrl,
      };
    }

    // Cached verdict may be 30s stale; re-check against a fresh row here.
    if (payload.status === "ok") {
      const verdict = await freshLinkVerdict(payload.link.id);
      if (!verdict.isValid) return toUnavailable(verdict);
    }

    if (payload.status === "invalid") {
      return toUnavailable(payload);
    }

    return resolveLinkContext(payload, request, {
      domain: payload.domainSlug,
      key: payload.key,
    });
  } catch (error) {
    console.error("Failed to fetch link data by domain and key:", error);
    return {
      link: null,
      redirectUrl: {
        notFoundUrl: null,
      },
    };
  }
}

export async function getLinkData(
  slugOrId: string,
  request?: {
    headers: Headers;
    cookieStore: Awaited<ReturnType<typeof import("next/headers").cookies>>;
  },
): Promise<LinkContext> {
  try {
    const payload = await loadLinkPayloadForRequest(slugOrId);

    if (payload.status === "not_found") {
      return {
        link: null,
        redirectUrl: payload.redirectUrl,
      };
    }

    // The cached verdict may be up to 30s old; re-check against a fresh
    // row here so a missed cache invalidation cannot serve a revoked link.
    if (payload.status === "ok") {
      const verdict = await freshLinkVerdict(payload.link.id);
      if (!verdict.isValid) return toUnavailable(verdict);
    }

    if (payload.status === "invalid") {
      return toUnavailable(payload);
    }

    return resolveLinkContext(payload, request);
  } catch (error) {
    console.error("Failed to fetch link data:", error);
    return {
      link: null,
      redirectUrl: {
        notFoundUrl: null,
      },
    };
  }
}

const embedViewLinkNotFound: LinkContext = {
  link: null,
  redirectUrl: { notFoundUrl: null },
};

function embedAppHost(): string | null {
  const raw = process.env["NEXT_PUBLIC_APP_URL"];
  if (!raw) return null;
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export async function loadEmbedViewLinkData(
  linkIdentifier: string,
  request: {
    headers: Headers;
    cookieStore: Awaited<ReturnType<typeof import("next/headers").cookies>>;
  },
): Promise<LinkContext> {
  const host = trustedEmbedHost(request.headers);
  const appHost = embedAppHost();

  const useDomainAndKey = shouldResolveByDomain(host, appHost, linkIdentifier);

  if (useDomainAndKey) {
    const normalizedDomain = normalizeDomain(host);
    if (!isRegistrableDomain(normalizedDomain)) {
      return embedViewLinkNotFound;
    }
    const decodedKey = decodeKey(linkIdentifier);
    if (!decodedKey || decodedKey.length > 255) {
      return embedViewLinkNotFound;
    }
    return getLinkDataByDomainAndKey(normalizedDomain, decodedKey, request);
  }

  return getLinkData(linkIdentifier, request);
}
