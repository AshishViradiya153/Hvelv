import "server-only";

import { z } from "zod";

import type {
  Document,
  DocumentVersionSummary,
} from "@/features/documents/server/service/documents.service";

export const documentSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  type: z.string().nullable(),
  contentType: z.string().nullable(),
  pageCount: z.number().int().nullable(),
  fileSize: z.number().int().nullable(),
  downloadOnly: z.boolean(),
  isArchived: z.boolean(),
  viewsCount: z.number().int(),
  linksCount: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export function toDocument(doc: Document) {
  return {
    id: doc.id,
    name: doc.name,
    description: doc.description,
    type: doc.type,
    contentType: doc.contentType,
    pageCount: doc.pageCount,
    fileSize: doc.fileSize,
    downloadOnly: doc.downloadOnly,
    isArchived: doc.isArchived,
    viewsCount: doc.viewsCount,
    linksCount: doc.linksCount,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function toVersion(version: DocumentVersionSummary) {
  return {
    id: version.id,
    versionNumber: version.versionNumber,
    versionName: version.versionName,
    type: version.type,
    contentType: version.contentType,
    originalFileName: version.originalFileName,
    fileSize: version.fileSize,
    pageCount: version.pageCount,
    isPrimary: version.isPrimary,
    processingStatus: version.processingStatus,
    processingError: version.processingError,
    createdAt: version.createdAt.toISOString(),
    updatedAt: version.updatedAt.toISOString(),
  };
}

export const DOCUMENT_FIELDS_ALLOWED = [
  "id",
  "name",
  "description",
  "type",
  "contentType",
  "pageCount",
  "fileSize",
  "downloadOnly",
  "isArchived",
  "viewsCount",
  "linksCount",
  "createdAt",
  "updatedAt",
  "primaryVersion",
] as const;
