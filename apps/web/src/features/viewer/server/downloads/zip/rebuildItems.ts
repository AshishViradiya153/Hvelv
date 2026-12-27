import "server-only";

import { db } from "@hvelv/db";

import type { BulkZipFile } from "@/lib/storage/bulkZip";
import { targetForVersionRow } from "@/lib/storage/versionKey";

import type { DownloadManifest } from "./manifest";
import { manifestItemToZipFile } from "./manifestItemMapping";

export async function rebuildItemsFromManifest(
  manifest: DownloadManifest,
  organizationId?: string | undefined,
): Promise<BulkZipFile[]> {
  const versionIds = [...new Set(manifest.items.map((i) => i.versionId))];
  if (versionIds.length === 0) return [];
  const documentIds = [...new Set(manifest.items.map((i) => i.documentId))];
  const versions = await db.query.DocumentVersion.findMany({
    columns: {
      id: true,
      documentId: true,
      type: true,
      originalFilePath: true,
      transcodedFilePath: true,
      contentType: true,
      pageCount: true,
      storageType: true,
      bucket: true,
      region: true,
      provider: true,
      endpoint: true,
      credentialId: true,
      keyPrefix: true,
      forcePathStyle: true,
    },
    where: {
      id: { in: versionIds },
      documentId: { in: documentIds },
      ...(organizationId ? { document: { organizationId } } : {}),
    },
  });
  const byId = new Map(versions.map((version) => [version.id, version]));
  const items: BulkZipFile[] = [];
  for (const item of manifest.items) {
    const version = byId.get(item.versionId);
    const mapped = manifestItemToZipFile(
      item,
      version,
      // Source reads follow the version's creation-time stamp, never the
      // archive row's queue-time target (destinations can change between).
      version ? targetForVersionRow(version) : undefined,
    );
    if (mapped) items.push(mapped);
  }
  return items;
}
