import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";

import { db, eq } from "@hvelv/db";
import type { PlanKey } from "@hvelv/stripe/catalog";

import {
  featureAllowed,
  getOrgPlanKey,
} from "@/features/billing/server/assertPlanLimit";
import { linkDomainFeature } from "@/features/billing/shared/plans/planUi";
import {
  getOrgProfileForViewer,
  type OrgViewerProfile,
} from "@/features/content/server/queries/org";
import {
  LINK_DATA_CACHE_TAG,
  linkByDomainKeyWhere,
  linkBySlugWhere,
  linkDataTag,
  linkLookupTag,
  loadLinkOrgByDomainKey,
  loadLinkOrgBySlug,
} from "@/features/links/server/status/cacheTags";
import { validateLinkStatus } from "@/features/links/server/status/linkStatus";
import { normalizeManagePerms } from "@/features/sharing/shared/file-requests/permissions/managePerms";
import { resolveViewerBrandKit } from "@/features/viewer/server/branding/resolveViewerBrandKit";
import { loadLinkPolicy } from "@/features/viewer/server/session/resolveSession";
import {
  loadDataroomSession,
  loadFileRequestSession,
} from "@/features/viewer/server/session/ssr";
import { andAll } from "@/lib/db/sqlPredicates";

import {
  findLink,
  mapLink,
  toCachedViewerLink,
  toClientSession,
  type CachedViewerLink,
  type LinkContext,
  type ViewerLink,
} from "./linkDataShared";

async function computeLinkPayload(slugOrId: string): Promise<
  | {
      status: "ok";
      link: CachedViewerLink;
      organization: OrgViewerProfile | null;
    }
  | {
      status: "not_found";
      redirectUrl: { notFoundUrl: string | null };
    }
  | {
      status: "invalid";
      reason?: "expired" | "inactive" | "archived" | "unavailable" | undefined;
      redirectUrl:
        | {
            expiredUrl?: string | null | undefined;
            notFoundUrl?: string | null | undefined;
          }
        | undefined;
    }
> {
  const linkRow = await findLink(linkBySlugWhere(slugOrId));
  const link = linkRow ? mapLink(linkRow) : null;

  if (!link) {
    return {
      status: "not_found",
      redirectUrl: { notFoundUrl: null },
    };
  }

  const validation = validateLinkStatus(link);
  if (!validation.isValid) {
    return {
      status: "invalid",
      reason: validation.reason,
      redirectUrl: validation.redirectUrl,
    };
  }

  const organization = link.organizationId
    ? await getOrgProfileForViewer(link.organizationId)
    : null;

  return {
    status: "ok",
    link: toCachedViewerLink(link),
    organization,
  };
}

/** Tagged by its own input and its org, so a room/brand-kit edit drops only
 * that organization's entries. The global tag is reserved for global changes. */
const loadLinkPayload = async (slugOrId: string) => {
  const organizationId = await loadLinkOrgBySlug(slugOrId);
  const tags = [LINK_DATA_CACHE_TAG, linkLookupTag({ slugOrId })];
  if (organizationId) tags.push(linkDataTag(organizationId));
  return unstable_cache(computeLinkPayload, ["get-link-data:by-id-or-key"], {
    revalidate: 30,
    tags,
  })(slugOrId);
};

export const loadLinkPayloadForRequest = cache(loadLinkPayload);

async function computePayloadByDomainKey(
  normalizedDomain: string,
  decodedKey: string,
): Promise<
  | {
      status: "ok";
      link: CachedViewerLink;
      organization: OrgViewerProfile | null;
      domainSlug: string;
      key: string;
    }
  | {
      status: "domain_missing";
      redirectUrl: { notFoundUrl: string | null };
    }
  | {
      status: "link_missing";
      redirectUrl: { notFoundUrl: string | null };
    }
  | {
      status: "invalid";
      reason?: "expired" | "inactive" | "archived" | "unavailable" | undefined;
      redirectUrl:
        | {
            expiredUrl?: string | null | undefined;
            notFoundUrl?: string | null | undefined;
          }
        | undefined;
    }
> {
  const domainColumns = {
    id: true,
    notFoundUrl: true,
    expiredUrl: true,
  } as const;
  const domainRecord = await db.query.Domain.findFirst({
    columns: domainColumns,
    where: { slug: normalizedDomain, verified: true, archived: false },
  });

  if (!domainRecord) {
    return {
      status: "domain_missing",
      redirectUrl: { notFoundUrl: null },
    };
  }

  // Bind to the resolved canonical domain record.
  const linkRow = await findLink((t) =>
    andAll(
      linkByDomainKeyWhere(normalizedDomain, decodedKey)(t),
      eq(t.domainId, domainRecord.id),
    ),
  );
  const link = linkRow ? mapLink(linkRow) : null;

  if (!link) {
    return {
      status: "link_missing",
      redirectUrl: { notFoundUrl: domainRecord.notFoundUrl ?? null },
    };
  }

  // Serve-time entitlement: a downgraded org's domain stops resolving
  // here even before any link save strips domainId (30s cache bound).
  if (
    !(await featureAllowed(
      link.organizationId,
      linkDomainFeature(link.linkType === "DATAROOM_LINK"),
    ))
  ) {
    return {
      status: "link_missing",
      redirectUrl: { notFoundUrl: domainRecord.notFoundUrl ?? null },
    };
  }

  const validation = validateLinkStatus(link);
  if (!validation.isValid) {
    return {
      status: "invalid",
      reason: validation.reason,
      redirectUrl: validation.redirectUrl,
    };
  }

  const organization = link.organizationId
    ? await getOrgProfileForViewer(link.organizationId)
    : null;

  return {
    status: "ok",
    link: toCachedViewerLink(link),
    organization,
    domainSlug: normalizedDomain,
    key: decodedKey,
  };
}

const loadLinkPayloadByDomainKey = async (domain: string, key: string) => {
  const organizationId = await loadLinkOrgByDomainKey(domain, key);
  const tags = [LINK_DATA_CACHE_TAG, linkLookupTag({ domain, key })];
  if (organizationId) tags.push(linkDataTag(organizationId));
  return unstable_cache(
    computePayloadByDomainKey,
    ["get-link-data:by-domain-and-key"],
    { revalidate: 30, tags },
  )(domain, key);
};

export const loadLinkByDomainKey = cache(loadLinkPayloadByDomainKey);

export function toUnavailable(payload: {
  reason?: "expired" | "inactive" | "archived" | "unavailable" | undefined;
  redirectUrl?:
    | {
        expiredUrl?: string | null | undefined;
        notFoundUrl?: string | null | undefined;
      }
    | undefined;
}): LinkContext {
  const hasRedirect =
    Boolean(payload.redirectUrl?.expiredUrl) ||
    Boolean(payload.redirectUrl?.notFoundUrl);

  if (
    !hasRedirect &&
    (payload.reason === "inactive" || payload.reason === "archived")
  ) {
    return {
      link: null,
      unavailable: payload.reason,
    };
  }

  return {
    link: null,
    redirectUrl: payload.redirectUrl,
  };
}

async function getDataroomSession(
  link: CachedViewerLink,
  request?: {
    headers: Headers;
    cookieStore: Awaited<ReturnType<typeof import("next/headers").cookies>>;
  },
): Promise<LinkContext["dataroomSession"]> {
  if (link.linkType !== "DATAROOM_LINK" || !link.dataRoomId || !request) {
    return null;
  }
  return toClientSession(
    await loadDataroomSession(
      {
        ...link,
        ...(await loadLinkPolicy(link.id)),
      },
      request,
    ),
  );
}

async function getFileRequestSession(
  link: CachedViewerLink,
  request?: {
    headers: Headers;
    cookieStore: Awaited<ReturnType<typeof import("next/headers").cookies>>;
  },
): Promise<LinkContext["collectSession"]> {
  if (link.linkType !== "FILE_REQUEST_LINK" || !request) {
    return null;
  }
  return toClientSession(
    await loadFileRequestSession(
      {
        ...link,
        ...(await loadLinkPolicy(link.id)),
      },
      request,
    ),
  );
}

/** Must apply the same status gate as every other entitlement read, or a
 * canceled/unpaid org keeps letting viewers upload. */
async function getUploadPlanKey(
  organizationId: string | null | undefined,
): Promise<PlanKey | null> {
  if (!organizationId) return null;
  return getOrgPlanKey(organizationId);
}

/** Dataroom and collect links may upload (open-bucket or Tasks). */
function needsUploadPlan(link: { linkType: string }): boolean {
  return (
    link.linkType === "DATAROOM_LINK" || link.linkType === "FILE_REQUEST_LINK"
  );
}

async function searchAllowedForLink(
  link: Pick<ViewerLink, "enableSearch" | "organizationId">,
): Promise<boolean> {
  if (!link.enableSearch) return false;
  return featureAllowed(link.organizationId, "documentSearch");
}

async function screenFencingAllowedForLink(
  link: Pick<ViewerLink, "enableScreenFencing" | "organizationId">,
): Promise<boolean> {
  if (!link.enableScreenFencing || !link.organizationId) return false;
  return featureAllowed(link.organizationId, "screenFencing");
}

function transformLinkData(
  link: CachedViewerLink,
  options?: {
    domain?: string | null | undefined;
    key?: string | null | undefined;
    searchAllowed?: boolean | undefined;
    screenFencingAllowed?: boolean | undefined;
    hasTasks?: boolean | undefined;
  },
): LinkContext["link"] {
  return {
    id: link.id,
    name: link.name,
    description: link.description,
    documentId: link.documentId,
    document: link.document,
    dataRoomId: link.dataRoomId,
    linkType: link.linkType,
    audienceType: link.audienceType,
    groupId: link.groupId,
    groupAllowForEveryone: link.groupAllowForEveryone,
    enableAllowList: link.enableAllowList,
    enableDenyList: link.enableDenyList,
    emailProtected: link.emailProtected,
    emailAuthenticated: link.emailAuthenticated,
    // CachedViewerLink derives this from the hash; the hash itself never ships.
    enablePassword: link.enablePassword,
    enableScreenshotProtection: !!link.enableScreenshotProtection,
    enableScreenFencing: Boolean(
      link.enableScreenFencing && options?.screenFencingAllowed,
    ), // Plan-gated (BusinessPlus+)
    enableSearch: Boolean(link.enableSearch && options?.searchAllowed),
    allowDownload: !!link.allowDownload,
    enableIndexFile: !!link.enableIndexFile,
    viewerUploadEnabled: link.viewerUploadEnabled,
    viewerFolderUploadEnabled: link.viewerFolderUploadEnabled,
    viewerManagePermissions: normalizeManagePerms(link.viewerManagePermissions),
    hasTasks: Boolean(options?.hasTasks),
    organizationId: link.organizationId,
    fileRequestNodeId: link.fileRequestNodeId ?? null,
    fileRequestDataRoomNodeId: link.fileRequestDataRoomNodeId ?? null,
    enableAgreement: link.enableAgreement,
    agreementDocumentId: link.agreementDocumentId,
    agreementDocument: link.agreementDocument,
    enableCustomMetaTag: link.enableCustomMetaTag,
    enableEmbed: link.enableEmbed,
    metaTitle: link.metaTitle,
    metaDescription: link.metaDescription,
    metaImage: link.metaImage,
    metaFavicon: link.metaFavicon,
    brandKitId: link.brandKitId ?? null,
    isActive: link.isActive,
    isArchived: link.isArchived,
    expiresAt: link.expiresAt,
    domain: options?.domain ?? undefined,
    key: options?.key ?? undefined,
  };
}

export async function resolveLinkContext(
  payload: {
    link: CachedViewerLink;
    organization: OrgViewerProfile | null;
  },
  request:
    | {
        headers: Headers;
        cookieStore: Awaited<ReturnType<typeof import("next/headers").cookies>>;
      }
    | undefined,
  options?: {
    domain?: string | null | undefined;
    key?: string | null | undefined;
  },
): Promise<LinkContext> {
  const [
    dataroomSession,
    collectSession,
    uploadPlanKey,
    searchAllowed,
    screenFencingAllowed,
    brandKit,
    hasTasks,
  ] = await Promise.all([
    getDataroomSession(payload.link, request),
    getFileRequestSession(payload.link, request),
    needsUploadPlan(payload.link)
      ? getUploadPlanKey(payload.link.organizationId)
      : Promise.resolve(null),
    searchAllowedForLink(payload.link),
    screenFencingAllowedForLink(payload.link),
    resolveViewerBrandKit({
      organizationId: payload.link.organizationId,
      brandKitId: payload.link.brandKitId,
    }),
    payload.link.linkType === "DATAROOM_LINK"
      ? import("@/features/datarooms/server/requests/linkSections").then((m) =>
          m.linkHasSection(payload.link.id),
        )
      : Promise.resolve(false),
  ]);

  return {
    link: transformLinkData(payload.link, {
      ...options,
      searchAllowed,
      screenFencingAllowed,
      hasTasks,
    }),
    organization: payload.organization,
    brandKit,
    uploadPlanKey,
    dataroomSession,
    collectSession,
    redirectUrl: undefined,
  };
}
