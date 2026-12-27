import "server-only";

import { db, eq, inArray } from "@hvelv/db";

import { descendantActiveRoomFolders } from "@/features/content/server/queries/folders/scope/descendantFolders";
import { folderPathResolver } from "@/features/content/server/queries/folders/scope/folderPaths";
import {
  resolveLinkDownloads,
  resolveTreeVisibility,
} from "@/features/sharing/server/permissions/linkDownloadPerms";
import { linkZipDeliveryEmail } from "@/features/viewer/server/downloads/bulk/linkDeliveryEmail";
import {
  linkZipWatermark,
  type LinkZipWatermarkView,
} from "@/features/viewer/server/downloads/bulk/linkWatermark";
import {
  assertZipItemCount,
  ZIP_MAX_ITEMS,
} from "@/features/viewer/server/downloads/request/limits";
import { ApiError } from "@/lib/api/errors";
import type { ZipVersionRef } from "@/lib/api/handlers/downloads/zipDownload";
import { getOrgMetadata } from "@/lib/api/organizationLookup";
import { andAll } from "@/lib/db/sqlPredicates";
import { metadataToSource } from "@/lib/utils/misc/jsonMetadata";

/** Shared view+link column sets for the public room ZIP downloads. */
const ROOM_VIEW_COLUMNS = {
  id: true,
  viewedAt: true,
  viewerEmail: true,
  viewerName: true,
  viewerId: true,
  verified: true,
  dataRoomId: true,
  groupId: true,
} as const;

const ROOM_LINK_COLUMNS = {
  id: true,
  linkType: true,
  allowDownload: true,
  expiresAt: true,
  isActive: true,
  isArchived: true,
  domainId: true,
  enableWatermark: true,
  watermarkConfigId: true,
  watermarkConfigJson: true,
  name: true,
  organizationId: true,
  audienceType: true,
  groupId: true,
  dataRoomId: true,
  documentId: true,
  enableAgreement: true,
  agreementDocumentId: true,
} as const;

const ROOM_LINK_WITH_BASE = {
  Domain: {
    columns: {
      id: true,
      archived: true,
      verified: true,
    },
  },
  document_documentId: {
    columns: { isAgreement: true },
  },
  watermarkConfig: {
    columns: {
      id: true,
      watermarkConfig: true,
    },
  },
} as const;

/** Bulk room download: view + link + the room's active document placements. */
export function roomViewQuery(viewId: string, linkId: string) {
  return {
    columns: ROOM_VIEW_COLUMNS,
    where: {
      id: viewId,
      linkId,
      viewType: "DATAROOM_VIEW",
      isArchived: false,
    },
    with: {
      Link: {
        columns: ROOM_LINK_COLUMNS,
        with: ROOM_LINK_WITH_BASE,
      },
      dataRoom: {
        columns: {
          id: true,
          isArchived: true,
          name: true,
          organizationId: true,
        },
        with: {
          nodes: {
            columns: {
              id: true,
              nodeType: true,
              parentId: true,
              name: true,
            },
            where: {
              spaceType: "DATAROOM",
              nodeType: "DOCUMENT",
              status: "active",
            },
            limit: ZIP_MAX_ITEMS + 1,
            with: {
              document: {
                columns: {
                  id: true,
                  name: true,
                  downloadOnly: true,
                },
                with: {
                  DocumentVersions: {
                    columns: {
                      id: true,
                      versionNumber: true,
                      type: true,
                      originalFilePath: true,
                      transcodedFilePath: true,
                      contentType: true,
                      storageType: true,
                      pageCount: true,
                    },
                    where: { isPrimary: true },
                    limit: 1,
                  },
                },
              },
            },
          },
        },
      },
    },
  } as const;
}

/** Folder download: view + link only; the subtree loads separately. */
export function folderViewQuery(viewId: string, linkId: string) {
  return {
    columns: ROOM_VIEW_COLUMNS,
    where: {
      id: viewId,
      linkId,
      viewType: "DATAROOM_VIEW",
      isArchived: false,
    },
    with: {
      Link: {
        columns: ROOM_LINK_COLUMNS,
        with: {
          ...ROOM_LINK_WITH_BASE,
          dataRoom: {
            columns: {
              isArchived: true,
            },
          },
        },
      },
    },
  } as const;
}

export interface RoomFolderTree {
  rootFolder: { id: string; name: string; parentId: string | null };
  rootPath: string;
  allFolders: Array<{
    id: string;
    name: string;
    path: string;
    parentId: string | null;
  }>;
  allDocuments: Array<{
    id: string;
    parentId: string | null;
    documentId: string | null;
    document: {
      id: string;
      name: string;
      downloadOnly: boolean | null;
      DocumentVersions: ZipVersionRef[];
    } | null;
  }>;
}

/** Root folder + descendant folders/documents for folder ZIP downloads
 * (public link and authed room handlers share this load). */
export async function loadRoomFolderDownloadTree(params: {
  dataRoomId: string;
  organizationId: string;
  rootFolderId: string;
}): Promise<RoomFolderTree> {
  const { dataRoomId, organizationId, rootFolderId } = params;
  const rootFolder = await db.query.node.findFirst({
    columns: {
      id: true,
      name: true,
      parentId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, rootFolderId),
          eq(t.dataRoomId, dataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
        ),
    },
  });
  if (!rootFolder) {
    throw new ApiError({
      code: "not_found",
      message: "Folder not found",
    });
  }

  const folderRows = await descendantActiveRoomFolders(
    rootFolder.id,
    dataRoomId,
    organizationId,
    ZIP_MAX_ITEMS + 1,
  );
  assertZipItemCount(folderRows.length);
  const pathOf = folderPathResolver(folderRows);
  const allFolders = folderRows.map((f) => ({
    id: f.id,
    name: f.name,
    path: pathOf(f.id),
    parentId: f.parentId ?? null,
  }));
  const folderIds = allFolders.map((f) => f.id);

  const allDocuments = await db.query.node.findMany({
    columns: {
      id: true,
      parentId: true,
      documentId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, dataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "DOCUMENT"),
          inArray(t.parentId, folderIds),
          eq(t.status, "active"),
        ),
    },
    limit: ZIP_MAX_ITEMS + 1,
    with: {
      document: {
        columns: {
          id: true,
          name: true,
          downloadOnly: true,
        },
        with: {
          DocumentVersions: {
            columns: {
              id: true,
              versionNumber: true,
              type: true,
              originalFilePath: true,
              transcodedFilePath: true,
              contentType: true,
              storageType: true,
              pageCount: true,
            },
            where: { isPrimary: true },
            limit: 1,
          },
        },
      },
    },
  });
  assertZipItemCount(allDocuments.length);

  return {
    rootFolder,
    rootPath: pathOf(rootFolder.id),
    allFolders,
    allDocuments,
  };
}

export interface LinkDownloadVisibility {
  documentPermissionMap: Map<string, boolean>;
  folderPermissionMap: Map<string, boolean>;
  hiddenIds: Set<string>;
}

/** Effective-download permission maps + tree visibility for link downloads. */
export async function resolveLinkDownloadVisibility(params: {
  linkId: string;
  dataRoomId: string;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  viewGroupId: string | null;
  linkGroupId: string | null;
  linkAllowDownload: boolean;
  folders: ReadonlyArray<{ id: string; parentId: string | null }>;
  documents: ReadonlyArray<{
    id: string;
    parentId: string | null;
    downloadOnly?: boolean | null | undefined;
  }>;
  extraNodes?:
    ReadonlyArray<{ id: string; parentId: string | null }> | undefined;
}): Promise<LinkDownloadVisibility> {
  const extraNodes = params.extraNodes ?? [];
  const nodeIds = [
    ...params.folders.map((f) => f.id),
    ...extraNodes.map((n) => n.id),
    ...params.documents.map((d) => d.id),
  ];
  const { documentPermissionMap, folderPermissionMap } =
    await resolveLinkDownloads({
      linkId: params.linkId,
      dataRoomId: params.dataRoomId,
      audienceType: params.audienceType,
      viewGroupId: params.viewGroupId,
      linkGroupId: params.linkGroupId,
      nodeIds,
      linkAllowDownload: params.linkAllowDownload,
      // Download-only documents the viewer can view stay downloadable.
      downloadOnlyByNodeId: new Map(
        params.documents
          .filter((d) => d.downloadOnly === true)
          .map((d) => [d.id, true]),
      ),
    });

  // Download surfaces hide by effective download flag, not view flag:
  // download-only docs have canView=false but stay downloadable.
  const canDownloadById = new Map<string, boolean>([
    ...folderPermissionMap,
    ...documentPermissionMap,
  ]);
  const { hiddenIds } = resolveTreeVisibility(
    [
      ...params.folders.map((f) => ({ id: f.id, parentId: f.parentId })),
      ...extraNodes.map((n) => ({ id: n.id, parentId: n.parentId })),
      ...params.documents.map((d) => ({ id: d.id, parentId: d.parentId })),
    ],
    canDownloadById,
  );
  return { documentPermissionMap, folderPermissionMap, hiddenIds };
}

/** Only S3-backed, non-Notion primary versions can be zipped. */
export function isPlainDownloadableVersion(
  version:
    (ZipVersionRef & { storageType?: string | null | undefined }) | undefined,
): boolean {
  return (
    version !== undefined &&
    version.type !== "notion" &&
    version.storageType === "S3_PATH"
  );
}

/** Claimed notify emails are delivery-only: never create/attach a Viewer identity. */
export function prepareLinkDeliveryEmail(params: {
  viewerEmail: string | null | undefined;
  notifyEmail: string | null | undefined;
  emailOptIn: boolean | null | undefined;
}): { deliveryEmail: string } {
  return {
    deliveryEmail: linkZipDeliveryEmail(
      params.viewerEmail,
      params.notifyEmail,
      { required: params.emailOptIn !== false },
    ),
  };
}

export async function prepareLinkZipMeta(
  request: Parameters<typeof linkZipWatermark>[0],
  view: LinkZipWatermarkView,
  organizationId: string,
) {
  const organization = await getOrgMetadata(organizationId);
  return {
    orgMetadataSource: metadataToSource(organization?.metadata),
    watermark: await linkZipWatermark(request, view),
  };
}
