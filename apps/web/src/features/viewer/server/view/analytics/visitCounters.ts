import "server-only";

import { eq, sql, type DbOrTx } from "@hvelv/db";
import { Link, Viewer } from "@hvelv/db/schema";

import { isVisitView } from "@/features/viewer/server/view/analytics/visitLogic";
import { chunkArray } from "@/lib/async/mapWithConcurrency";

export function isViewerUpload(input: {
  uploadedByViewerId?: string | null | undefined;
  isAgreement?: boolean | undefined;
}): boolean {
  return Boolean(input.uploadedByViewerId) && !input.isAgreement;
}

export async function bumpViewCounts(
  dbOrTx: DbOrTx,
  input: {
    linkId: string;
    viewerId?: string | null | undefined;
    viewType: string;
    documentId?: string | null | undefined;
    /** The view row is the room visit (deep link with no landing view yet). */
    isRoomSessionView?: boolean | undefined;
  },
): Promise<void> {
  const writes: Promise<unknown>[] = [];
  const sessionVisit = isVisitView(input);

  if (sessionVisit) {
    writes.push(
      dbOrTx
        .update(Link)
        .set({ viewsCount: sql`${Link.viewsCount} + 1` })
        .where(eq(Link.id, input.linkId)),
    );
  }

  if (input.viewerId) {
    writes.push(
      dbOrTx
        .update(Viewer)
        .set({
          ...(sessionVisit
            ? { viewsCount: sql`${Viewer.viewsCount} + 1` }
            : {}),
          lastViewedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(Viewer.id, input.viewerId)),
    );
  }

  if (writes.length > 0) {
    await Promise.all(writes);
  }
}

export async function bumpViewerUploadCount(
  dbOrTx: DbOrTx,
  viewerId: string | null | undefined,
  delta: number,
): Promise<void> {
  if (!viewerId || delta === 0) return;
  await dbOrTx
    .update(Viewer)
    .set({
      uploadsCount: sql`GREATEST(${Viewer.uploadsCount} + ${delta}, 0)`,
      updatedAt: new Date(),
    })
    .where(eq(Viewer.id, viewerId));
}

export async function bumpViewerUploadCounts(
  dbOrTx: DbOrTx,
  viewerIds: Array<string | null | undefined>,
  delta: 1 | -1,
): Promise<void> {
  const byViewer = new Map<string, number>();
  for (const viewerId of viewerIds) {
    if (!viewerId) continue;
    byViewer.set(viewerId, (byViewer.get(viewerId) ?? 0) + 1);
  }
  const ordered = [...byViewer.entries()].sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  if (ordered.length === 0) return;
  // One VALUES-batched UPDATE per chunk instead of one statement per viewer
  // (also fixes lock acquisition order vs the old unordered Promise.all).
  for (const chunk of chunkArray(ordered, 1000)) {
    const values = sql.join(
      chunk.map(
        ([viewerId, n]) => sql`(${viewerId}::uuid, ${delta * n}::integer)`,
      ),
      sql`, `,
    );
    await dbOrTx.execute(sql`
      UPDATE "Viewer" v
      SET "uploadsCount" = GREATEST(v."uploadsCount" + d."delta", 0),
          "updatedAt" = now()
      FROM (VALUES ${values}) AS d("id", "delta")
      WHERE v."id" = d."id"
    `);
  }
}
