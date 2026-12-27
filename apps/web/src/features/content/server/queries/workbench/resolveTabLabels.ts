import "server-only";

import { db, eq, inArray, isNull } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import { contentScopeForRole } from "@/features/auth";
import type { ResolvedLabel } from "@/features/organization";
import type { OrganizationContext } from "@/lib/api/context";
import { resolveDataroomForAccess } from "@/lib/api/dataroomOwnership";
import { filterAccessibleDocuments } from "@/lib/api/documentOwnership";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

import { tabLabelIds, type TabLabelIds } from "./tabLabelIds.ts";

export type TabLabelMap = Record<string, ResolvedLabel>;

/** Tab labels come from here, not the routed page; keys are `targetKey`. */
export async function resolveTabLabels(
  context: Pick<OrganizationContext, "organizationId" | "userId" | "role">,
  input: TabLabelIds & { dataroomId?: string | undefined },
): Promise<TabLabelMap> {
  const { documentIds, folderIds, linkIds } = tabLabelIds(input);
  const dataroomId = input.dataroomId?.trim() || undefined;

  // Room-scoped tabs must not resolve through library visibility rules, so the
  // room is access-checked up front. Throws 404 for members excluded from it.
  if (dataroomId) {
    await resolveDataroomForAccess(context, dataroomId);
  }

  const [folderRows, documentLabels, linkRows] = await Promise.all([
    folderIds.length
      ? db.query.node.findMany({
          columns: { id: true, name: true },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.organizationId, context.organizationId),
                eq(t.nodeType, "FOLDER"),
                eq(t.status, "active"),
                inArray(t.id, folderIds),
                dataroomId
                  ? andAll(
                      eq(t.spaceType, "DATAROOM"),
                      eq(t.dataRoomId, dataroomId),
                    )
                  : orAll(
                      andAll(
                        eq(t.spaceType, "LIBRARY"),
                        isNull(t.dataRoomId),
                        // they own (same contract as every library read).
                        ...[],
                      ),
                      andAll(
                        eq(t.spaceType, "PERSONAL"),
                        eq(t.ownerId, context.userId),
                      ),
                    ),
              ),
          },
        })
      : Promise.resolve([] as Array<{ id: string; name: string }>),

    documentIds.length
      ? resolveDocumentLabels(context, documentIds, dataroomId)
      : Promise.resolve({} as TabLabelMap),

    linkIds.length
      ? db.query.Link.findMany({
          columns: {
            id: true,
            name: true,
            documentId: true,
            dataRoomId: true,
          },
          where: {
            RAW: (t) =>
              andAll(
                inArray(t.id, linkIds),
                eq(t.organizationId, context.organizationId),
              ),
          },
        })
      : Promise.resolve(
          [] as Array<{
            id: string;
            name: string | null;
            documentId: string | null;
            dataRoomId: string | null;
          }>,
        ),
  ]);

  const accessibleDocumentIds = await filterAccessibleDocuments(
    context,
    linkRows
      .map((row) => row.documentId)
      .filter((documentId): documentId is string => Boolean(documentId)),
  );
  const labels: TabLabelMap = { ...documentLabels };
  for (const row of folderRows) labels[`folder:${row.id}`] = { name: row.name };
  // Dataroom links resolve only when the actor can see that room.
  const { roomVisibleToActor } = await import("@/lib/api/roomExclusion");
  const visibleRoomIds = new Map<string, boolean>();
  for (const row of linkRows) {
    if (row.dataRoomId) {
      let visible = visibleRoomIds.get(row.dataRoomId);
      if (visible === undefined) {
        visible = await roomVisibleToActor(row.dataRoomId, {
          userId: context.userId,
          scope: contentScopeForRole(context.role),
        });
        visibleRoomIds.set(row.dataRoomId, visible);
      }
      if (!visible) continue;
    }
    if (row.documentId && !accessibleDocumentIds.has(row.documentId)) continue;
    // `Link.name` is nullable: an unnamed link is reported as absent so the
    // client keeps the tab unresolved instead of inventing a title for it.
    if (row.name?.trim()) labels[`link:${row.id}`] = { name: row.name };
  }
  return labels;
}

async function resolveDocumentLabels(
  context: Pick<OrganizationContext, "organizationId" | "userId" | "role">,
  documentIds: string[],
  dataroomId: string | undefined,
): Promise<TabLabelMap> {
  // Library tabs honour the document ACL; room tabs are already gated by the
  // dataroom access check above and only need placement in that room.
  const scopedIds: string[] = dataroomId
    ? await documentIdsPlacedInRoom(context, documentIds, dataroomId)
    : [...(await filterAccessibleDocuments(context, documentIds))];

  if (scopedIds.length === 0) return {};

  const documents = await db.query.document.findMany({
    columns: { id: true, name: true, contentType: true, type: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, scopedIds),
          eq(t.organizationId, context.organizationId),
          eq(t.status, "active"),
        ),
    },
  });

  const labels: TabLabelMap = {};
  for (const doc of documents) {
    const icon = doc.contentType ?? doc.type;
    labels[`document:${doc.id}`] = icon
      ? { name: doc.name, icon }
      : { name: doc.name };
  }
  return labels;
}

async function documentIdsPlacedInRoom(
  context: Pick<OrganizationContext, "organizationId" | "userId" | "role">,
  documentIds: string[],
  dataroomId: string,
): Promise<string[]> {
  const rows = await db
    .select({ documentId: node.documentId })
    .from(node)
    .where(
      andAll(
        inArray(node.documentId, documentIds),
        eq(node.organizationId, context.organizationId),
        eq(node.dataRoomId, dataroomId),
        eq(node.spaceType, "DATAROOM"),
        eq(node.nodeType, "DOCUMENT"),
        eq(node.status, "active"),
      ),
    );
  return [
    ...new Set(rows.flatMap((r) => (r.documentId ? [r.documentId] : []))),
  ];
}
