import "server-only";

import { createHash } from "node:crypto";

import { normalizeZipPathOrEmpty } from "@/lib/storage/zipPath";

type DownloadManifestFile = {
  documentId: string;
  versionId: string;
  versionNumber?: number | undefined;
  sourceNodeId?: string | null | undefined;
  relativePath: string;
};

export type DownloadManifest = {
  items: DownloadManifestFile[];
  directories?: string[] | undefined;
};

const MANIFEST_FORMAT_VERSION = 4;

function normalizeDirectory(dir: string): string {
  // Same canonical rule the archive writer applies to directory entries.
  return normalizeZipPathOrEmpty(dir);
}

export function manifestDirectories(manifest: DownloadManifest): string[] {
  const dirs = new Set<string>();
  for (const dir of manifest.directories ?? []) {
    const normalized = normalizeDirectory(dir);
    if (normalized) dirs.add(normalized);
  }
  return [...dirs].sort();
}

function normalizeItem(item: DownloadManifestFile): string {
  return [
    item.documentId.trim(),
    item.versionId.trim(),
    (item.sourceNodeId ?? "").trim(),
    item.relativePath.replace(/\\/g, "/").replace(/^\/+/, ""),
  ].join("|");
}

export function hashDownloadManifest(manifest: DownloadManifest): string {
  const lines = [
    ...manifest.items.map(normalizeItem),
    ...manifestDirectories(manifest).map((dir) => `dir|${dir}`),
  ].sort();
  return createHash("sha256").update(lines.join("\n")).digest("hex");
}

export function hashWatermark(watermark: unknown): string {
  if (
    !watermark ||
    (watermark as { enabled?: boolean | undefined }).enabled === false
  ) {
    return "nowm";
  }
  return createHash("sha256")
    .update(JSON.stringify(watermark))
    .digest("hex")
    .slice(0, 16);
}

/** MUST include the security scope - never dedupe purely on content,
 * otherwise obtaining job A's id could grant access scoped to B. */
export function buildDedupeKey(args: {
  organizationId: string;
  scopeType: string;
  scopeId: string;
  manifestHash: string;
  watermarkHash: string;
  requesterScope?: string | null | undefined;
}): string {
  const parts = [
    `v${MANIFEST_FORMAT_VERSION}`,
    args.organizationId,
    `${args.scopeType}:${args.scopeId}`,
    args.manifestHash,
    args.watermarkHash,
  ];
  if (args.requesterScope) parts.push(args.requesterScope);
  return parts.join("|");
}
