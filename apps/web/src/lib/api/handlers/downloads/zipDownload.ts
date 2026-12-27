import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import {
  queuedJobBody,
  type QueuedZipKind,
} from "@/features/viewer/server/downloads/bulk/queuedZip";
import { assertZipHasFiles } from "@/features/viewer/server/downloads/request/limits";
import { requestDownload } from "@/features/viewer/server/downloads/request/requestDownload";
import { readDownloadOptions } from "@/features/viewer/server/downloads/request/requestOptions";
import { type DownloadManifest } from "@/features/viewer/server/downloads/zip/manifest";
import { readJsonBody } from "@/lib/api/utils";
import {
  bulkZipFilesFromFolders,
  type ZipFolderBuilder,
} from "@/lib/storage/bulkZip";
import { normalizeZipPath } from "@/lib/storage/zipPath";
import { sanitizeZipFileName } from "@/lib/utils/file/sanitizeZipFilename";

export type ZipVersionRef = {
  id: string;
  versionNumber?: number | undefined;
  type: string | null;
  originalFilePath: string | null;
  transcodedFilePath: string | null;
  contentType: string | null;
  pageCount: number | null;
};

/** One downloadable placement (a doc node under a folder, or at room root). */
export type ZipPlacement = {
  nodeId: string;
  parentId: string | null;
  documentId: string;
  fileName: string;
  version: ZipVersionRef | undefined;
};

export type ZipFolderRef = { id: string; path: string; name: string };

/** Shared builder+manifest loop for folder/room ZIP downloads: one entry per
 * placement, manifest relativePath always equals the ZIP entry path. */
export function addPlacementsToZip(args: {
  builder: ZipFolderBuilder;
  manifest: DownloadManifest;
  folders: ZipFolderRef[];
  placements: ZipPlacement[];
  sortByName?: boolean | undefined;
  manifestDirOf: (folder: ZipFolderRef) => string;
  rootManifestDir?: string | undefined;
}): void {
  const { builder, manifest, folders, placements } = args;
  const byFolder = new Map<string, ZipPlacement[]>();
  const rootPlacements: ZipPlacement[] = [];
  for (const placement of placements) {
    if (placement.parentId == null) {
      rootPlacements.push(placement);
    } else {
      const list = byFolder.get(placement.parentId) ?? [];
      list.push(placement);
      byFolder.set(placement.parentId, list);
    }
  }
  const byName = (a: ZipPlacement, b: ZipPlacement) =>
    a.fileName.localeCompare(b.fileName);
  const addOne = (
    placement: ZipPlacement,
    builderPath: string,
    manifestDir: string,
  ) => {
    const version = placement.version;
    if (!version) return;
    const fileKey = version.transcodedFilePath || version.originalFilePath;
    if (!fileKey) return;
    builder.addFile({
      path: builderPath,
      fileName: placement.fileName,
      fileKey,
      fileType: version.type || undefined,
      numPages: version.pageCount || undefined,
      contentType: version.contentType,
    });
    if (!placement.documentId) return;
    manifest.items.push({
      documentId: placement.documentId,
      versionId: version.id,
      ...(version.versionNumber !== undefined
        ? { versionNumber: version.versionNumber }
        : {}),
      sourceNodeId: placement.nodeId,
      // Canonicalized exactly like the writer's entry name.
      relativePath: normalizeZipPath(`${manifestDir}/${placement.fileName}`),
    });
  };

  const roots = args.sortByName
    ? rootPlacements.toSorted(byName)
    : rootPlacements;
  for (const placement of roots) {
    addOne(placement, "/", args.rootManifestDir ?? "");
  }
  for (const folder of folders) {
    const folderDocs = byFolder.get(folder.id) ?? [];
    const sorted = args.sortByName ? folderDocs.toSorted(byName) : folderDocs;
    for (const placement of sorted) {
      addOne(placement, folder.path, args.manifestDirOf(folder));
    }
    if (sorted.length === 0) {
      builder.ensureFolder(folder.path, folder.name);
    }
  }
}

type RequestDownloadArgs = Parameters<typeof requestDownload>[0];

/** Shared ZIP queue tail: empty check, options read, sanitize, queue, emit
 * hook, queued response. Callers own auth/gating, delivery email, and the
 * requestDownload identity fields. */
export async function queueZipDownload(args: {
  request: NextRequest;
  builder: ZipFolderBuilder;
  manifest: DownloadManifest;
  zipName: string;
  zipFallback: string;
  emailOptIn?: boolean | undefined;
  emailTo: string | null;
  audience: QueuedZipKind;
  requestArgs: Omit<
    RequestDownloadArgs,
    "zipFileName" | "manifest" | "items" | "emailTo" | "emailOptIn" | "req"
  >;
  onQueued?: ((reused: boolean) => void) | undefined;
  /** v1 door: wrap the queued-job body as `{ data }` (wire preserved). */
  envelopeData?: boolean | undefined;
}): Promise<NextResponse> {
  assertZipHasFiles(args.builder.fileKeys.length);
  const emailOptIn =
    args.emailOptIn ??
    readDownloadOptions(await readJsonBody(args.request)).emailOptIn;
  const zipFileName = sanitizeZipFileName(args.zipName, args.zipFallback);
  const { jobId, reused, status } = await requestDownload({
    ...args.requestArgs,
    zipFileName,
    manifest: args.manifest,
    items: bulkZipFilesFromFolders(args.builder.folderStructure),
    emailTo: args.emailTo,
    emailOptIn,
    req: args.request,
  });
  args.onQueued?.(reused);
  const fileName = zipFileName.toLowerCase().endsWith(".zip")
    ? zipFileName
    : `${zipFileName}.zip`;
  const body = queuedJobBody(fileName, args.audience, jobId, {
    emailOptIn,
    reused,
    status,
  });
  return NextResponse.json(args.envelopeData ? { data: body } : body);
}
