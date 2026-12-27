import type React from "react";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { toast } from "sonner";

import type { RoomTreeRef } from "@/features/datarooms";
import {
  createFoldersBulkForUpload,
  type BulkFolderMap,
} from "@/lib/actions/folderBulk";
import { toRequestError } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import {
  decodeTusKey,
  normalizeFolderPath,
  parentPath,
} from "@/lib/utils/upload/paths";

import type { FileType, UploadResultType } from "./uploadMetadata";

export type PendingDocument = {
  clientFileId: string;
  name: string;
  key: string;
  contentType: string | null;
  fileSize: number | null;
  numPages?: number | undefined;
  sheetNames?: Array<string | null> | undefined;
  relativePath: string | null;
  sourceFile: FileType;
};

export type BuiltUploadBatch = {
  documents: PendingDocument[];
  skipped: Array<{ id: string; name: string }>;
};

export function buildPendingDocuments(
  successful: NonNullable<UploadResultType["successful"]>,
  params: {
    activePageCountMapRef: React.RefObject<Map<string, number | null>>;
    activeSheetNamesMapRef: React.RefObject<Map<string, string[]>>;
  },
): BuiltUploadBatch {
  const { activePageCountMapRef, activeSheetNamesMapRef } = params;
  const documents: PendingDocument[] = [];
  const skipped: Array<{ id: string; name: string }> = [];

  for (const file of successful) {
    const uploadUrl = file.uploadURL;
    const s3Key = uploadUrl ? decodeTusKey(uploadUrl) : null;
    if (!s3Key) {
      skipped.push({ id: file.id, name: file.name });
      continue;
    }

    const relative = (file.meta as { relativePath?: string | null | undefined })
      .relativePath;
    const rawParent = parentPath(relative);
    const relativePath =
      rawParent && normalizeFolderPath(rawParent)
        ? normalizeFolderPath(rawParent)
        : null;

    documents.push({
      clientFileId: file.id,
      name: file.name,
      key: s3Key,
      contentType: file.type,
      fileSize: file.size ?? null,
      numPages: activePageCountMapRef.current.get(file.id) ?? undefined,
      sheetNames: activeSheetNamesMapRef.current.get(file.id),
      relativePath,
      sourceFile: file,
    });
  }

  return { documents, skipped };
}

export async function createUploadBatch(input: {
  pendingDocuments: PendingDocument[];
  destinationFolderId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  organizationId: string;
  libraryVisible: boolean | undefined;
  tagId: string | undefined;
  space?: "library" | "personal" | undefined;
  treeRef?: React.RefObject<RoomTreeRef | null> | undefined;
  intoSectionId?: string | null | undefined;
  translate: (descriptor: MessageDescriptor) => string;
}): Promise<{
  created: Array<{
    id: string;
    name: string;
    contentType: string | null;
    clientFileId: string;
  }>;
  failedClientFileIds: string[];
}> {
  const created: Array<{
    id: string;
    name: string;
    contentType: string | null;
    clientFileId: string;
  }> = [];

  if (input.pendingDocuments.length === 0) {
    toast.error(input.translate(msg`Uploaded but failed to save documents`));
    return { created, failedClientFileIds: [] };
  }

  const isRoomRootUpload = Boolean(
    input.dataRoomId && !input.destinationFolderId,
  );

  let folderMap: BulkFolderMap = {};
  const folderPathSet = new Set<string>();
  for (const pending of input.pendingDocuments) {
    if (pending.relativePath) folderPathSet.add(pending.relativePath);
  }

  if (folderPathSet.size > 0) {
    try {
      const folderResult = await createFoldersBulkForUpload({
        folderPaths: Array.from(folderPathSet),
        destinationFolderId: input.destinationFolderId ?? null,
        organizationId: input.organizationId,
        dataRoomId: input.dataRoomId || null,
        isRoomRootUpload,
        libraryVisible: input.libraryVisible,
        tagId: input.tagId,
        intoSectionId: input.intoSectionId,
        space: input.space,
      });

      if (folderResult.success) {
        folderMap = folderResult.data.folderMap;

        if (folderResult.data.dataroomFolders && input.treeRef?.current) {
          input.treeRef.current.addFolders(
            folderResult.data.dataroomFolders.map((folder) => ({
              id: folder.id,
              name: folder.name,
              parentId: folder.parentId,
              hasChildren: false,
              documentsCount: 0,
            })),
          );
        }

        if (input.treeRef?.current) {
          for (const folderId of input.treeRef.current.getExpandedFolders()) {
            input.treeRef.current.refreshFolderChildren(folderId);
          }
        }

        for (const failure of folderResult.data.failed) {
          toast.error(input.translate(msg`Couldn't create folder`), {
            description: `${failure.path}: ${failure.error}`,
          });
        }
      } else {
        toast.error(
          input.translate(msg`Uploaded, but folders could not be created`),
          {
            description: folderResult.error,
          },
        );
      }
    } catch (error) {
      console.error("Error creating folders:", error);
      toast.error(
        input.translate(msg`Uploaded, but folders could not be created`),
      );
    }
  }

  type BulkCreated = {
    clientFileId: string;
    id: string;
    name: string;
    parentId: string | null;
  };
  type BulkFailed = { clientFileId: string; name: string; error: string };

  let bulkRows: { created: BulkCreated[]; failed: BulkFailed[] };
  let bulkErrorToasted = false;
  try {
    const res = await orgFetch("/api/v1/documents/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documents: input.pendingDocuments.map(
          ({
            clientFileId,
            name,
            key,
            contentType,
            fileSize,
            numPages,
            sheetNames,
            relativePath,
          }) => ({
            clientFileId,
            name,
            key,
            contentType,
            fileSize,
            numPages,
            sheetNames,
            relativePath,
          }),
        ),
        destinationFolderId: input.destinationFolderId ?? null,
        dataRoomId: input.dataRoomId ?? null,
        isRoomRootUpload,
        libraryVisible: input.libraryVisible,
        tagId: input.tagId,
        folderMap,
        intoSectionId: input.intoSectionId ?? null,
        space: input.space,
      }),
    });
    if (!res.ok) {
      const error = await toRequestError(res);
      toast.error(input.translate(msg`Uploaded but failed to save documents`), {
        description: error.message,
      });
      // Throw so the caller unmarks handled keys and keeps the files for
      // retry instead of silently orphaning the uploaded bytes.
      bulkErrorToasted = true;
      throw error;
    } else {
      const rawBody: unknown = await res.json();
      bulkRows = ((rawBody as { data?: unknown }).data ?? rawBody) as {
        created: BulkCreated[];
        failed: BulkFailed[];
      };
    }
  } catch (error: unknown) {
    if (bulkErrorToasted) throw error;
    console.error("Error saving documents after upload:", error);
    toast.error(input.translate(msg`Uploaded but failed to save documents`), {
      description:
        error instanceof Error
          ? error.message
          : input.translate(
              msg`The files uploaded but could not be saved. Please refresh to see if they were created.`,
            ),
    });
    throw error instanceof Error
      ? error
      : new Error("Failed to save uploaded documents");
  }

  {
    const createdByClientId = new Map(
      bulkRows.created.map((doc) => [doc.clientFileId, doc]),
    );

    for (const pending of input.pendingDocuments) {
      const saved = createdByClientId.get(pending.clientFileId);
      if (saved) {
        created.push({
          id: saved.id,
          name: saved.name,
          contentType: pending.contentType,
          clientFileId: pending.clientFileId,
        });
      }
    }
    const failedClientFileIds = input.pendingDocuments
      .filter((p) => !createdByClientId.has(p.clientFileId))
      .map((p) => p.clientFileId);

    if (bulkRows.failed.length > 0) {
      for (const failure of bulkRows.failed) {
        toast.error(
          input.translate(msg`Uploaded but failed to save document`),
          {
            description: `${failure.name}: ${failure.error}`,
          },
        );
      }
    }
    return { created, failedClientFileIds };
  }
}
