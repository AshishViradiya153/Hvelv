import "server-only";

import { and, count, db, desc, eq, max } from "@hvelv/db";
import { document, LinkPreset as LinkPresetTable } from "@hvelv/db/schema";
import { type LinkPresetListRow } from "@hvelv/shared/api/schemas/link-presets";

import { buildCountMaxUpdatedEtag } from "@/lib/local-first/etag";
import { singleflight } from "@/lib/utils/async/singleflight";

interface PresetOrgOptions {
  organizationId: string;
}

/** DB row shape: the documented list fields with Date columns. */
export type LinkPreset = LinkPresetListRow;

export interface LinkPresetsVersion {
  count: number;
  maxUpdatedAtMs: number;
}

const presetColumns = {
  id: true,
  name: true,
  isDefault: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function getLinkPresetsVersion(
  organizationId: string,
): Promise<LinkPresetsVersion> {
  return singleflight(`link-presets-version:${organizationId}`, () =>
    loadLinkPresetsVersion(organizationId),
  );
}

async function loadLinkPresetsVersion(
  organizationId: string,
): Promise<LinkPresetsVersion> {
  const [agg] = await db
    .select({
      count: count(),
      maxUpdatedAt: max(LinkPresetTable.updatedAt),
    })
    .from(LinkPresetTable)
    .where(eq(LinkPresetTable.organizationId, organizationId));

  return {
    count: agg?.count ?? 0,
    maxUpdatedAtMs: agg?.maxUpdatedAt?.getTime() ?? 0,
  };
}

export function buildLinkPresetsEtag(version: LinkPresetsVersion): string {
  return buildCountMaxUpdatedEtag(version.count, version.maxUpdatedAtMs);
}

export async function getAllPresets(
  params: PresetOrgOptions,
): Promise<LinkPreset[]> {
  return db.query.LinkPreset.findMany({
    columns: presetColumns,
    where: { organizationId: params.organizationId },
    orderBy: (t) => [desc(t.createdAt), desc(t.id)],
  });
}

/** Preset ids whose agreement requirement points at a missing/inactive doc. */
export async function getPresetAgreementIssueIds(
  organizationId: string,
): Promise<string[]> {
  const rows = await db
    .select({ id: LinkPresetTable.id, docId: document.id })
    .from(LinkPresetTable)
    .leftJoin(
      document,
      and(
        eq(document.id, LinkPresetTable.agreementDocumentId),
        eq(document.organizationId, organizationId),
        eq(document.status, "active"),
      ),
    )
    .where(
      and(
        eq(LinkPresetTable.organizationId, organizationId),
        eq(LinkPresetTable.enableAgreement, true),
      ),
    );
  return rows.filter((row) => !row.docId).map((row) => row.id);
}
