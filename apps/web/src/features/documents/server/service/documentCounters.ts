import "server-only";

import { and, eq, sql, type DbOrTx } from "@hvelv/db";
import { document } from "@hvelv/db/schema";

import { chunkArray } from "@/lib/async/mapWithConcurrency";

export async function bumpDocumentViewCount(
  dbOrTx: DbOrTx,
  documentId: string | null | undefined,
  organizationId: string,
): Promise<void> {
  if (!documentId) return;
  await dbOrTx
    .update(document)
    .set({ viewCount: sql`${document.viewCount} + 1` })
    .where(
      and(
        eq(document.id, documentId),
        eq(document.organizationId, organizationId),
      ),
    );
}

export async function bumpDocumentLinkCount(
  dbOrTx: DbOrTx,
  documentId: string | null | undefined,
  delta: number,
  organizationId: string,
): Promise<void> {
  if (!documentId || delta === 0) return;
  await dbOrTx
    .update(document)
    .set({
      linkCount: sql`GREATEST(${document.linkCount} + ${delta}, 0)`,
    })
    .where(
      and(
        eq(document.id, documentId),
        eq(document.organizationId, organizationId),
      ),
    );
}

export async function bumpDocumentLinkCounts(
  dbOrTx: DbOrTx,
  deltas: ReadonlyMap<string, number>,
  organizationId: string,
): Promise<void> {
  const ordered = [...deltas]
    .filter(([, delta]) => delta !== 0)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  if (ordered.length === 0) return;
  for (const chunk of chunkArray(ordered, 1000)) {
    const values = sql.join(
      chunk.map(
        ([documentId, delta]) => sql`(${documentId}::uuid, ${delta}::integer)`,
      ),
      sql`, `,
    );
    await dbOrTx.execute(sql`
      UPDATE "document" d
      SET "linkCount" = GREATEST(d."linkCount" + v."delta", 0)
      FROM (VALUES ${values}) AS v("id", "delta")
      WHERE d."id" = v."id" AND d."organizationId" = ${organizationId}
    `);
  }
}
