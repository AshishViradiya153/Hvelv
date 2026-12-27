import "server-only";

import { db, type SQL } from "@hvelv/db";
import type {
  ContentStatus,
  LinkAudienceType,
  ViewerManagePerm,
} from "@hvelv/db/enums";
import { Link } from "@hvelv/db/schema";
import type { PlanKey } from "@hvelv/stripe/catalog";

import { type OrgViewerProfile } from "@/features/content/server/queries/org";
import type { SessionSummary } from "@/features/viewer/server/session";
import type { ViewerBrandKit } from "@/features/viewer/shared/branding/viewerBrandKit";
import type { LinkDocumentProfile } from "@/features/viewer/shared/view/links/access/linkAccess";

/** Client-safe slice of a viewer session — no raw session id. */
export type ClientViewerSession = {
  hasValidSession: true;
  email?: string | undefined;
  viewId?: string | undefined;
  viewerId?: string | undefined;
};

export function toClientSession(
  session: SessionSummary | null | undefined,
): ClientViewerSession | null {
  if (!session) return null;
  const { email, viewId, viewerId } = session;
  return { hasValidSession: true, email, viewId, viewerId };
}

export interface LinkContext {
  link: {
    id: string;
    documentId: string | null;
    document: LinkDocumentProfile | null;
    dataRoomId: string | null;
    linkType: string;
    audienceType?: LinkAudienceType | null | undefined;
    groupId?: string | null | undefined;
    groupAllowForEveryone?: boolean | null | undefined;
    enableAllowList?: boolean | null | undefined;
    enableDenyList?: boolean | null | undefined;
    emailProtected: boolean;
    emailAuthenticated: boolean;
    enablePassword: boolean;
    enableScreenshotProtection: boolean;
    enableScreenFencing: boolean;
    enableSearch: boolean;
    organizationId: string;
    fileRequestNodeId: string | null;
    fileRequestDataRoomNodeId?: string | null | undefined;
    allowDownload: boolean;
    enableIndexFile?: boolean | null | undefined;
    viewerUploadEnabled?: boolean | undefined;
    viewerFolderUploadEnabled?: boolean | undefined;
    viewerManagePermissions?: ViewerManagePerm[] | undefined;
    /** Tasks tab when a board section is attached. */
    hasTasks?: boolean | undefined;
    enableAgreement: boolean | null;
    agreementDocumentId: string | null;
    agreementDocument: {
      id: string;
      name: string;
      isAgreement: boolean;
    } | null;
    enableCustomMetaTag: boolean | null;
    enableEmbed: boolean;
    metaTitle: string | null;
    metaDescription: string | null;
    metaImage: string | null;
    metaFavicon: string | null;
    name: string | null;
    description: string | null;
    domain?: string | null | undefined;
    key?: string | null | undefined;
    isActive: boolean;
    isArchived: boolean;
    expiresAt: Date | null;
    brandKitId?: string | null | undefined;
  } | null;
  organization?: OrgViewerProfile | null | undefined;
  /** Resolved brand kit (assigned or org default). */
  brandKit?: ViewerBrandKit | null | undefined;
  uploadPlanKey?: PlanKey | null | undefined;
  dataroomSession?: ClientViewerSession | null | undefined;
  collectSession?: ClientViewerSession | null | undefined;
  redirectUrl?:
    | {
        expiredUrl?: string | null | undefined;
        notFoundUrl?: string | null | undefined;
      }
    | undefined;
  unavailable?: "inactive" | "archived" | undefined;
}

const LINK_COLUMNS = {
  id: true,
  name: true,
  description: true,
  documentId: true,
  dataRoomId: true,
  linkType: true,
  audienceType: true,
  groupId: true,
  emailProtected: true,
  emailAuthenticated: true,
  password: true,
  isArchived: true,
  isActive: true,
  expiresAt: true,
  domainId: true,
  enableScreenshotProtection: true,
  enableScreenFencing: true,
  enableSearch: true,
  allowDownload: true,
  enableIndexFile: true,
  viewerUploadEnabled: true,
  viewerFolderUploadEnabled: true,
  viewerManagePermissions: true,
  enableAgreement: true,
  agreementDocumentId: true,
  organizationId: true,
  allowList: true,
  denyList: true,
  enableAllowList: true,
  enableDenyList: true,
  enableCustomMetaTag: true,
  enableEmbed: true,
  metaTitle: true,
  metaDescription: true,
  metaImage: true,
  metaFavicon: true,
  fileRequestNodeId: true,
  fileRequestDataRoomNodeId: true,
  brandKitId: true,
} as const;

const LINK_WITH = {
  document_documentId: {
    columns: {
      isAgreement: true,
      type: true,
      contentType: true,
      downloadOnly: true,
      fileSize: true,
      viewOrientation: true,
      externalUri: true,
      name: true,
      status: true,
      deletedAt: true,
      isArchived: true,
    },
  },
  dataRoom: {
    columns: {
      isArchived: true,
    },
  },
  Domain: {
    columns: {
      id: true,
      archived: true,
      verified: true,
      expiredUrl: true,
      notFoundUrl: true,
    },
  },
  document_agreementDocumentId: {
    columns: {
      id: true,
      name: true,
      isAgreement: true,
    },
  },
  ViewerGroup: {
    columns: {
      allowForEveryone: true,
    },
  },
} as const;

export function mapLink(row: LinkRow): ViewerLink {
  const {
    document_documentId,
    document_agreementDocumentId,
    Domain: domain,
    dataRoom,
    ViewerGroup,
    ...rest
  } = row;

  return {
    ...rest,
    document: document_documentId ?? null,
    agreementDocument: document_agreementDocumentId ?? null,
    domain: domain ?? null,
    dataRoom: dataRoom ?? null,
    groupAllowForEveryone: ViewerGroup?.allowForEveryone ?? null,
  };
}

export async function findLink(buildWhere: (t: typeof Link) => SQL) {
  return db.query.Link.findFirst({
    columns: LINK_COLUMNS,
    with: LINK_WITH,
    where: { RAW: (t) => buildWhere(t) },
  });
}

export function toCachedViewerLink(link: ViewerLink): CachedViewerLink {
  // Never serialize recipient lists or internals into the page payload.
  const {
    password,
    allowList: _allowList,
    denyList: _denyList,
    ...rest
  } = link;
  return {
    ...rest,
    enablePassword: Boolean(password),
    // Lists themselves stay off the wire; only the fact that a gate exists
    // is needed by the client to agree with the server about auth state.
    enableAllowList: Boolean(link.enableAllowList),
    enableDenyList: Boolean(link.enableDenyList),
  };
}

export type ViewerLink = {
  id: string;
  name: string | null;
  description: string | null;
  documentId: string | null;
  document: {
    isAgreement: boolean;
    type: string | null;
    contentType: string | null;
    downloadOnly: boolean;
    fileSize: number | null;
    viewOrientation: "HORIZONTAL" | "VERTICAL";
    externalUri: string | null;
    name: string;
    status: ContentStatus;
    deletedAt: Date | string | null;
    isArchived: boolean;
  } | null;
  dataRoomId: string | null;
  dataRoom: {
    isArchived: boolean;
  } | null;
  linkType: string;
  audienceType: LinkAudienceType | null;
  groupId: string | null;
  groupAllowForEveryone: boolean | null;
  emailProtected: boolean;
  emailAuthenticated: boolean;
  password: string | null;
  isArchived: boolean;
  isActive: boolean;
  expiresAt: Date | null;
  domainId: string | null;
  domain: {
    id: string;
    archived: boolean;
    verified: boolean;
    expiredUrl: string | null;
    notFoundUrl: string | null;
  } | null;
  enableScreenshotProtection: boolean | null;
  enableScreenFencing: boolean | null;
  enableSearch: boolean | null;
  allowDownload: boolean | null;
  enableIndexFile: boolean | null;
  viewerUploadEnabled: boolean;
  viewerFolderUploadEnabled: boolean;
  viewerManagePermissions: ViewerManagePerm[];
  enableAgreement: boolean | null;
  agreementDocumentId: string | null;
  agreementDocument: {
    id: string;
    name: string;
    isAgreement: boolean;
  } | null;
  organizationId: string;
  fileRequestNodeId: string | null;
  fileRequestDataRoomNodeId: string | null;
  allowList: string[] | null;
  denyList: string[] | null;
  enableAllowList: boolean | null;
  enableDenyList: boolean | null;
  enableCustomMetaTag: boolean | null;
  enableEmbed: boolean;
  metaTitle: string | null;
  metaDescription: string | null;
  metaImage: string | null;
  metaFavicon: string | null;
  brandKitId: string | null;
};

export type LinkRow = NonNullable<Awaited<ReturnType<typeof findLink>>>;

/** Cacheable viewer payload without secrets; never use it for policy (use loadLinkPolicy). */
export type CachedViewerLink = Omit<
  ViewerLink,
  "password" | "allowList" | "denyList"
> & {
  enablePassword: boolean;
};
