import "server-only";

import { sql, type DbOrTx } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import { resolveInsertBounds, type InsertBounds } from "./insertBoundsPlan";
import { nodeScopeWhere, type NodeScope } from "./scope";

/** Batch insertBounds: one statement resolves the lo/hi key window for every
 *  parent, with the same index seeks as the single-parent path so generated
 *  keys stay byte-identical. `sectionPosition` targets that section's group. */
export async function loadInsertBoundsBatch(
  tx: DbOrTx,
  scope: NodeScope,
  parentIds: readonly string[],
  sectionPosition: string | null,
): Promise<Map<string, InsertBounds>> {
  const bounds = new Map<string, InsertBounds>();
  if (parentIds.length === 0) return bounds;
  const parents = sql.join(
    parentIds.map((id) => sql`(${id}::uuid)`),
    sql`, `,
  );
  const { rows } = await tx.execute<{
    id: string;
    lastPosition: string | null;
    sectionPosition: string | null;
    positionBeforeSection: string | null;
  }>(sql`
    SELECT p.id,
      last_sibling.position AS "lastPosition",
      next_section.position AS "sectionPosition",
      before_section.position AS "positionBeforeSection"
    FROM (VALUES ${parents}) AS p(id)
    LEFT JOIN LATERAL (
      SELECT position FROM node
      WHERE ${nodeScopeWhere(node, scope)} AND node.status = 'active'
        AND node."parentId" = p.id
      ORDER BY position COLLATE "C" DESC LIMIT 1
    ) last_sibling ON true
    LEFT JOIN LATERAL (
      SELECT position FROM node
      WHERE ${nodeScopeWhere(node, scope)} AND node.status = 'active'
        AND node."parentId" = p.id AND node."nodeType" = 'SECTION'
        AND (${sectionPosition}::text IS NULL OR position COLLATE "C" > ${sectionPosition})
      ORDER BY position COLLATE "C" ASC LIMIT 1
    ) next_section ON true
    LEFT JOIN LATERAL (
      SELECT position FROM node
      WHERE ${nodeScopeWhere(node, scope)} AND node.status = 'active'
        AND node."parentId" = p.id
        AND position COLLATE "C" < next_section.position
      ORDER BY position COLLATE "C" DESC LIMIT 1
    ) before_section ON next_section.position IS NOT NULL
  `);
  for (const row of rows) {
    bounds.set(
      row.id,
      resolveInsertBounds({
        lastPosition: row.lastPosition,
        sectionPosition: row.sectionPosition,
        positionBeforeSection: row.positionBeforeSection,
      }),
    );
  }
  return bounds;
}
