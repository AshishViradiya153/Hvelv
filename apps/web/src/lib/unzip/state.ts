import "server-only";

import { db, eq, sql } from "@hvelv/db";
import { document, DocumentVersion } from "@hvelv/db/schema";

import { andAll } from "@/lib/db/sqlPredicates";

import type { UnzipJobState } from "./types";

export async function markUnzipCancelled(documentId: string): Promise<boolean> {
  const updated = await db
    .update(document)
    .set({
      metadata: sql`jsonb_set(
        coalesce(${document.metadata}, '{}'::jsonb),
        '{unzipCancel}',
        'true'::jsonb
      )`,
    })
    .where(
      andAll(
        eq(document.id, documentId),
        sql`coalesce(${document.metadata}->>'unzipCancel', 'false') <> 'true'`,
        // Terminal statuses — keep in sync with UNZIP_TERMINAL_STATUSES in types.ts.
        sql`coalesce(${document.metadata}->'unzip'->>'status', '') NOT IN ('COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED')`,
      ),
    )
    .returning({ id: document.id });
  return updated.length > 0;
}

export async function clearUnzipCancelled(documentId: string): Promise<void> {
  await db
    .update(document)
    .set({
      metadata: sql`jsonb_set(
        coalesce(${document.metadata}, '{}'::jsonb),
        '{unzipCancel}',
        'null'::jsonb,
        true
      )`,
    })
    .where(eq(document.id, documentId));
}

export async function updateUnzipState(
  documentId: string,
  patch: Partial<UnzipJobState>,
  organizationId?: string,
): Promise<boolean> {
  // Per-key jsonb_set merges: no read-modify-write of the whole blob, so
  // concurrent patches (task vs sweep) cannot clobber each other's keys.
  const entries: Array<[string, unknown]> = Object.entries(
    patch as Record<string, unknown>,
  ).filter((entry) => entry[1] !== undefined);
  entries.push(["updatedAt", new Date().toISOString()]);
  let metadataExpr = sql`coalesce(${document.metadata}, '{}'::jsonb)`;
  for (const [key, value] of entries) {
    metadataExpr = sql`jsonb_set(${metadataExpr}, ${`{unzip,${key}}`}::text[], ${JSON.stringify(value ?? null)}::jsonb, true)`;
  }
  const updated = await db
    .update(document)
    .set({ metadata: metadataExpr })
    .where(
      andAll(
        organizationId
          ? andAll(
              eq(document.id, documentId),
              eq(document.organizationId, organizationId),
            )
          : eq(document.id, documentId),
        sql`coalesce(${document.metadata}->>'unzipCancel', 'false') <> 'true'`,
      ),
    )
    .returning({ id: document.id });
  return updated.length > 0;
}

export async function primaryVersionProcessing(documentId: string): Promise<{
  id: string;
  processingStatus: (typeof DocumentVersion.$inferSelect)["processingStatus"];
  processingAttempts: number;
  updatedAt: Date;
} | null> {
  const version = await db.query.DocumentVersion.findFirst({
    columns: {
      id: true,
      processingStatus: true,
      processingAttempts: true,
      updatedAt: true,
    },
    where: { documentId, isPrimary: true },
  });
  return version ?? null;
}
