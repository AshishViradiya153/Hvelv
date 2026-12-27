import { defined } from "@/lib/defined";

import "server-only";

import { asc, db, eq, fk, inArray, isNull, relatedCount, sql } from "@hvelv/db";
import { Link, nodePermission, ViewerGroup } from "@hvelv/db/schema";
import { MAX_TREE_DEPTH } from "@hvelv/shared/lib/treeDepth";

import { manageableDataroomWhere } from "@/features/content/server";
import { filterAccessibleRoomIds } from "@/features/datarooms/server";
import {
  permissionRowKey,
  resolveNearestAncestorPerms,
  type PermissionRow,
} from "@/features/sharing/server/permissions/ancestorPerms";
import {
  aggregatePlacementFlags,
  docEffectivePerm,
  storedFromRow,
  type PermResolveIn,
} from "@/features/sharing/server/permissions/effectivePerm";
import {
  aggregateNodePerms,
  resolveEffectivePerms,
} from "@/features/sharing/server/permissions/effectivePerms";
import { aggregateTargetFlags } from "@/features/sharing/server/permissions/nodePermWrite";
import {
  clampPermsPage,
  PERMS_PAGE_DEFAULT,
  permsPageCount,
  type PermsPage,
} from "@/features/sharing/shared/permissions/permsParams.ts";
import type {
  PermsGroupRow,
  PermsLinkRow,
  PermsMatrix,
  PermsRoom,
} from "@/features/sharing/shared/permissions/permsTypes";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

interface PermsMatrixOptions {
  organizationId: string;
  documentId: string;
  userId: string;
  scope: "ALL" | "SHARED";
  dataroomId?: string | null | undefined;
  linksPage?: number | undefined;
  linksPerPage?: number | undefined;
  groupsPage?: number | undefined;
  groupsPerPage?: number | undefined;
}
export async function getPermsMatrix(
  params: PermsMatrixOptions,
): Promise<PermsMatrix | null> {
  const doc = await db.query.document.findFirst({
    where: {
      id: params.documentId,
      organizationId: params.organizationId,
      status: "active",
    },
    columns: {
      id: true,
      downloadOnly: true,
    },
    with: {
      nodes: {
        where: { spaceType: "DATAROOM", status: "active" },
        columns: { id: true },
        with: {
          dataRoom: {
            columns: { id: true, name: true },
          },
        },
      },
    },
  });
  if (!doc) {
    return null;
  }
  const dataroomMap = buildDataroomMap(doc);
  const accessibleRoomIds = await filterAccessibleRoomIds({
    organizationId: params.organizationId,
    userId: params.userId,
    scope: params.scope,
    candidateIds: [...dataroomMap.keys()],
    excludeArchived: true,
  });
  const accessibleIdSet = new Set(accessibleRoomIds);
  const datarooms = [...dataroomMap.values()]
    .filter((dataroom) => accessibleIdSet.has(dataroom.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const selectedDataroomId = resolveSelectedDataroomId(
    datarooms,
    params.dataroomId,
  );
  const linksPaginationInput = clampPermsPage(
    params.linksPage ?? 1,
    params.linksPerPage ?? PERMS_PAGE_DEFAULT,
  );
  const groupsPaginationInput = clampPermsPage(
    params.groupsPage ?? 1,
    params.groupsPerPage ?? PERMS_PAGE_DEFAULT,
  );
  if (!selectedDataroomId) {
    return {
      datarooms,
      selectedDataroomId: null,
      dataroom: null,
      links: [],
      groups: [],
      review: null,
      linksPagination: paginationMeta(
        linksPaginationInput.page,
        linksPaginationInput.perPage,
        0,
      ),
      groupsPagination: paginationMeta(
        groupsPaginationInput.page,
        groupsPaginationInput.perPage,
        0,
      ),
    };
  }
  const selectedDataroom = defined(
    datarooms.find((dataroom) => dataroom.id === selectedDataroomId),
  );
  const now = new Date();
  const manageableLinkWhere = manageableDataroomWhere(Link, now);
  const linkScopeWhere = andAll(
    eq(Link.organizationId, params.organizationId),
    eq(Link.linkType, "DATAROOM_LINK"),
    eq(Link.dataRoomId, selectedDataroomId),
    manageableLinkWhere,
  );
  const groupScopeWhere = andAll(
    eq(ViewerGroup.organizationId, params.organizationId),
    eq(ViewerGroup.dataRoomId, selectedDataroomId),
    isNull(ViewerGroup.archivedAt),
  );
  const [linksTotal, groupsTotal, links, groups, roomDocNodes] =
    await Promise.all([
      db.$count(Link, linkScopeWhere),
      db.$count(ViewerGroup, groupScopeWhere),
      db.query.Link.findMany({
        where: {
          RAW: (t) =>
            andAll(
              eq(t.organizationId, params.organizationId),
              eq(t.linkType, "DATAROOM_LINK"),
              eq(t.dataRoomId, selectedDataroomId),
              manageableDataroomWhere(t, now),
            ),
        },
        columns: {
          id: true,
          name: true,
          audienceType: true,
          allowDownload: true,
          groupId: true,
        },
        with: {
          ViewerGroup: {
            columns: {
              id: true,
              name: true,
            },
            extras: {
              permissionsCount: (t) =>
                relatedCount(
                  nodePermission,
                  sql`${fk(nodePermission.groupId)} = ${t.id}`,
                ),
            },
          },
        },
        extras: {
          permissionsCount: (t) =>
            relatedCount(
              nodePermission,
              sql`${fk(nodePermission.linkId)} = ${t.id} and ${fk(nodePermission.pendingReview)} = false`,
            ),
        },
        orderBy: (t) => [asc(t.name), asc(t.createdAt), asc(t.id)],
        offset: linksPaginationInput.skip,
        limit: linksPaginationInput.perPage,
      }),
      db.query.ViewerGroup.findMany({
        where: {
          RAW: (t) =>
            andAll(
              eq(t.organizationId, params.organizationId),
              eq(t.dataRoomId, selectedDataroomId),
              isNull(t.archivedAt),
            ),
        },
        columns: {
          id: true,
          name: true,
        },
        extras: {
          linksCount: (t) =>
            relatedCount(
              Link,
              sql`${fk(Link.groupId)} = ${t.id}
            and ${fk(Link.linkType)} = 'DATAROOM_LINK'
            and ${fk(Link.isArchived)} = false
            and ${fk(Link.isActive)} = true
             and (${fk(Link.expiresAt)} is null or ${fk(Link.expiresAt)} >= ${now})`,
            ),
        },
        orderBy: { name: "asc", id: "asc" },
        offset: groupsPaginationInput.skip,
        limit: groupsPaginationInput.perPage,
      }),
      db.query.node.findMany({
        columns: { id: true, pendingReview: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.documentId, params.documentId),
              eq(t.dataRoomId, selectedDataroomId),
              eq(t.spaceType, "DATAROOM"),
              eq(t.nodeType, "DOCUMENT"),
              eq(t.status, "active"),
            ),
        },
      }),
    ]);
  const placementNodeIds = roomDocNodes.map((n) => n.id);
  const nodePerms =
    placementNodeIds.length > 0
      ? await db.query.nodePermission.findMany({
          columns: {
            linkId: true,
            groupId: true,
            nodeId: true,
            canView: true,
            canDownload: true,
            pendingReview: true,
          },
          where: {
            RAW: (t) => andAll(inArray(t.nodeId, placementNodeIds)),
          },
        })
      : [];
  const linkFlagRows = new Map<
    string,
    Array<{
      canView: boolean;
      canDownload: boolean;
    }>
  >();
  const groupFlagRows = new Map<
    string,
    Array<{
      canView: boolean;
      canDownload: boolean;
    }>
  >();
  const pendingLinkIds = new Set(
    nodePerms
      .filter((row) => row.linkId && row.pendingReview)
      .map((row) => row.linkId as string),
  );
  for (const row of nodePerms) {
    if (row.linkId) {
      const list = linkFlagRows.get(row.linkId) ?? [];
      list.push({ canView: row.canView, canDownload: row.canDownload });
      linkFlagRows.set(row.linkId, list);
    }
    if (row.groupId) {
      const list = groupFlagRows.get(row.groupId) ?? [];
      list.push({ canView: row.canView, canDownload: row.canDownload });
      groupFlagRows.set(row.groupId, list);
    }
  }
  const downloadOnlyByNodeId = doc.downloadOnly
    ? new Map(placementNodeIds.map((id) => [id, true]))
    : undefined;
  const parentCache = new Map<string, string | null>();
  const linkIds = links.map((link) => link.id);
  const groupIds = [
    ...new Set([
      ...links.flatMap((link) =>
        link.audienceType === "GROUP" && link.groupId ? [link.groupId] : [],
      ),
      // Page groups resolve ancestor flags below; prefetch covers them too.
      ...groups.map((group) => group.id),
    ]),
  ];
  const permissionRows = new Map<string, PermissionRow[]>();
  // Ancestors carry the nearest-ancestor rows effective-perm walks need: collect chains once (seeding
  // the parent cache) so prefetch covers them instead of two DB walks per link.
  const ancestorIds = new Set<string>();
  if (placementNodeIds.length > 0) {
    let frontier = placementNodeIds;
    for (
      let depth = 0;
      depth < MAX_TREE_DEPTH && frontier.length > 0;
      depth += 1
    ) {
      const parents = await db.query.node.findMany({
        columns: { id: true, parentId: true },
        where: {
          RAW: (t) =>
            andAll(
              inArray(t.id, frontier),
              andAll(
                eq(t.dataRoomId, selectedDataroomId),
                eq(t.spaceType, "DATAROOM"),
                eq(t.status, "active"),
              ),
            ),
        },
      });
      const next: string[] = [];
      for (const parentRow of parents) {
        parentCache.set(parentRow.id, parentRow.parentId);
        if (parentRow.parentId && !ancestorIds.has(parentRow.parentId)) {
          ancestorIds.add(parentRow.parentId);
          next.push(parentRow.parentId);
        }
      }
      frontier = next;
    }
  }
  const prefetchNodeIds = [...placementNodeIds, ...ancestorIds];
  const prefetchedRows =
    placementNodeIds.length > 0 && (linkIds.length > 0 || groupIds.length > 0)
      ? await db.query.nodePermission.findMany({
          columns: {
            ownerType: true,
            linkId: true,
            groupId: true,
            nodeId: true,
            canView: true,
            canDownload: true,
          },
          where: {
            RAW: (t) =>
              andAll(
                inArray(t.nodeId, prefetchNodeIds),
                orAll(
                  andAll(eq(t.ownerType, "LINK"), inArray(t.linkId, linkIds)),
                  andAll(
                    eq(t.ownerType, "GROUP"),
                    inArray(t.groupId, groupIds),
                  ),
                ),
              ),
          },
        })
      : [];
  for (const row of prefetchedRows) {
    const ownerId = row.ownerType === "LINK" ? row.linkId : row.groupId;
    if (!ownerId) continue;
    const key = permissionRowKey(row.ownerType, ownerId);
    const list = permissionRows.get(key) ?? [];
    list.push({
      nodeId: row.nodeId,
      canView: row.canView,
      canDownload: row.canDownload,
    });
    permissionRows.set(key, list);
  }
  const effectiveByLink = new Map<
    string,
    {
      canView: boolean;
      canDownload: boolean;
      source: PermsLinkRow["effective"]["source"];
    }
  >();
  // Each link costs two ancestor walks; run them with a small bound instead of
  // serializing the whole matrix page behind one link at a time.
  await mapWithConcurrency(links, 5, async (link) => {
    const perms = await resolveEffectivePerms(db, {
      dataRoomId: selectedDataroomId,
      nodeIds: placementNodeIds,
      linkId: link.id,
      audienceType: link.audienceType,
      linkGroupId: link.groupId,
      linkAllowDownload: link.allowDownload === true,
      downloadOnlyByNodeId,
      parentCache,
      permissionRows,
    });
    effectiveByLink.set(link.id, aggregateNodePerms(perms, placementNodeIds));
  });
  const linkRows = mapLinkRows(
    links,
    doc.downloadOnly,
    linkFlagRows,
    groupFlagRows,
    effectiveByLink,
    pendingLinkIds,
  );
  const reviewState =
    roomDocNodes.find((n) => n.pendingReview === "NEW")?.pendingReview ??
    roomDocNodes.find((n) => n.pendingReview)?.pendingReview ??
    null;
  const review =
    reviewState !== null
      ? {
          state: reviewState,
          taskSubmission:
            (await db.query.dataRoomBoardItemSubmission.findFirst({
              columns: { id: true },
              where: {
                dataRoomId: selectedDataroomId,
                documentId: params.documentId,
                status: "PENDING_REVIEW",
              },
            })) !== undefined,
        }
      : null;
  // Group rows resolve nearest-ancestor flags like links do: a group deny
  // on a parent folder must show on the group row, not just exact-row flags.
  const groupStoredById = new Map<string, PermsGroupRow["stored"]>();
  await mapWithConcurrency(groups, 5, async (group) => {
    if (placementNodeIds.length === 0) {
      groupStoredById.set(
        group.id,
        storedFromFlagRows(groupFlagRows.get(group.id) ?? []),
      );
      return;
    }
    const byNode = await resolveNearestAncestorPerms(db, {
      dataRoomId: selectedDataroomId,
      nodeIds: placementNodeIds,
      grantee: { ownerType: "GROUP", groupId: group.id },
      parentCache,
      permissionRows,
    });
    if (byNode.size === 0) {
      groupStoredById.set(
        group.id,
        storedFromFlagRows(groupFlagRows.get(group.id) ?? []),
      );
      return;
    }
    // OR across placements (any granted placement grants), including the
    // row-less default: a stored deny in one folder must not hide the other
    // placement's default access.
    groupStoredById.set(
      group.id,
      aggregatePlacementFlags(byNode, placementNodeIds),
    );
  });
  const groupRows: PermsGroupRow[] = groups.map((group) => ({
    id: group.id,
    name: group.name,
    linkCount: group.linksCount,
    stored:
      groupStoredById.get(group.id) ??
      storedFromFlagRows(groupFlagRows.get(group.id) ?? []),
  }));
  return {
    datarooms,
    selectedDataroomId,
    dataroom: {
      id: selectedDataroom.id,
      name: selectedDataroom.name,
    },
    links: linkRows,
    groups: groupRows,
    review,
    linksPagination: paginationMeta(
      linksPaginationInput.page,
      linksPaginationInput.perPage,
      linksTotal,
    ),
    groupsPagination: paginationMeta(
      groupsPaginationInput.page,
      groupsPaginationInput.perPage,
      groupsTotal,
    ),
  };
}
type LinkWithPermissions = {
  id: string;
  name: string | null;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  allowDownload: boolean | null;
  groupId: string | null;
  ViewerGroup: {
    id: string;
    name: string;
    permissionsCount: number;
  } | null;
  permissionsCount: number;
};
function storedFromFlagRows(
  rows: Array<{
    canView: boolean;
    canDownload: boolean;
  }>,
) {
  const agg = aggregateTargetFlags(rows);
  return storedFromRow(agg.hasRow ? agg : null);
}
function buildLinkResolutionInput(
  link: LinkWithPermissions,
  downloadOnly: boolean,
  linkFlags: Map<
    string,
    Array<{
      canView: boolean;
      canDownload: boolean;
    }>
  >,
  groupFlags: Map<
    string,
    Array<{
      canView: boolean;
      canDownload: boolean;
    }>
  >,
): {
  linkPermission: PermResolveIn["linkPermission"];
  groupPermission: PermResolveIn["groupPermission"];
  resolution: PermResolveIn;
} {
  const linkPermission = storedFromFlagRows(linkFlags.get(link.id) ?? []);
  const groupPermission =
    link.groupId != null
      ? storedFromFlagRows(groupFlags.get(link.groupId) ?? [])
      : null;
  return {
    linkPermission,
    groupPermission,
    resolution: {
      downloadOnly,
      linkPermission,
      groupPermission,
      audienceType: link.audienceType,
      linkAllowDownload: link.allowDownload ?? false,
    },
  };
}
function mapLinkRows(
  links: LinkWithPermissions[],
  downloadOnly: boolean,
  linkFlags: Map<
    string,
    Array<{
      canView: boolean;
      canDownload: boolean;
    }>
  >,
  groupFlags: Map<
    string,
    Array<{
      canView: boolean;
      canDownload: boolean;
    }>
  >,
  effectiveByLink: Map<
    string,
    {
      canView: boolean;
      canDownload: boolean;
      source: PermsLinkRow["effective"]["source"];
    }
  >,
  pendingLinkIds: ReadonlySet<string>,
): PermsLinkRow[] {
  return links.map((link) => {
    const { linkPermission, resolution } = buildLinkResolutionInput(
      link,
      downloadOnly,
      linkFlags,
      groupFlags,
    );
    return {
      id: link.id,
      name: link.name,
      audienceType: link.audienceType,
      groupId: link.groupId,
      groupName: link.ViewerGroup?.name ?? null,
      isGranularLink: link.permissionsCount > 0,
      pendingReview: pendingLinkIds.has(link.id),
      permission: linkPermission,
      // Enforcement (ancestor + group) is the source of truth; keep the
      // exact-row `source` label for the UI, but use the resolved flags.
      effective: (() => {
        const fallback = docEffectivePerm(resolution);
        const resolved = effectiveByLink.get(link.id);
        return resolved ? { ...fallback, ...resolved } : fallback;
      })(),
    };
  });
}
function paginationMeta(
  page: number,
  perPage: number,
  total: number,
): PermsPage {
  return {
    page,
    perPage,
    total,
    pageCount: permsPageCount(total, perPage),
  };
}
function buildDataroomMap(doc: {
  nodes: {
    dataRoom: {
      id: string;
      name: string;
    } | null;
  }[];
}): Map<string, PermsRoom> {
  const dataroomMap = new Map<string, PermsRoom>();
  for (const row of doc.nodes) {
    if (!row.dataRoom) continue;
    dataroomMap.set(row.dataRoom.id, {
      id: row.dataRoom.id,
      name: row.dataRoom.name,
    });
  }
  return dataroomMap;
}
function resolveSelectedDataroomId(
  datarooms: PermsRoom[],
  requestedId?: string | null,
): string | null {
  if (datarooms.length === 0) return null;
  if (
    requestedId &&
    datarooms.some((dataroom) => dataroom.id === requestedId)
  ) {
    return requestedId;
  }
  if (datarooms.length === 1) {
    return defined(datarooms[0]).id;
  }
  return null;
}
