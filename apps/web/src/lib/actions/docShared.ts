import { z } from "zod";

import { nameField } from "@hvelv/shared/api/schemas/v1-writes";
import {
  dataroomIdSchema,
  documentIdSchema,
  organizationIdSchema,
} from "@hvelv/shared/lib/ids";

import { MAX_PAGES_LIMIT } from "@/lib/constants/content";

export const createDocSchema = z
  .object({
    name: nameField({ trim: true }),
    key: z.string().optional(),
    externalUri: z.url().optional(),
    contentType: z.string().nullable().optional(),
    fileSize: z.number().int().nonnegative().nullable().optional(),
    numPages: z.number().int().min(0).max(MAX_PAGES_LIMIT).optional(),
    sheetNames: z.array(z.string().nullable()).optional(),
    type: z.string().optional(),
    destinationFolderId: z.string().nullable().optional(),
    relativePath: z.string().max(1024).nullable().optional(),
    dataRoomId: dataroomIdSchema.nullable().optional(),
    roomTargetFolderId: z.string().nullable().optional(),
    tagId: z.string().optional(),
    organizationId: organizationIdSchema,
    isAgreement: z.boolean().optional(),
    isRoomRootUpload: z.boolean().optional(),
    libraryVisible: z.boolean().optional(),
    space: z.enum(["library", "personal"]).optional(),
  })
  .refine((data) => data.key || data.externalUri, {
    error: "Either key or externalUri must be provided",
    path: ["key"],
  })
  .superRefine((data, ctx) => {
    if (data.roomTargetFolderId !== undefined && !data.dataRoomId) {
      ctx.addIssue({
        code: "custom",
        message: "Pick a data room when choosing a data room folder",
        path: ["dataRoomId"],
      });
    }
  });

export interface DocCreateOptions {
  name: string;
  key?: string | undefined;
  externalUri?: string | undefined;
  contentType?: string | null | undefined;
  fileSize?: number | null | undefined;
  numPages?: number | undefined;
  sheetNames?: Array<string | null> | undefined;
  type?: string | undefined;
  destinationFolderId?: string | null | undefined;
  relativePath?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  roomTargetFolderId?: string | null | undefined;
  tagId?: string | undefined;
  organizationId: string;
  isRoomRootUpload?: boolean | undefined;
  libraryVisible?: boolean | undefined;
  isAgreement?: boolean | undefined;
  space?: "library" | "personal" | undefined;
}

export const addDocVersionSchema = z
  .object({
    documentId: documentIdSchema,
    organizationId: organizationIdSchema,
    key: z.string().optional(), // Absent for Notion documents
    externalUri: z.url().optional(),
    type: z.string().optional(),
    contentType: z.string().nullable().optional(),
    fileSize: z.number().int().nonnegative().nullable().optional(),
    numPages: z.number().int().min(0).max(MAX_PAGES_LIMIT).optional(),
    sheetNames: z.array(z.string().nullable()).optional(),
    versionName: z.string().nullable().optional(),
    originalFileName: z.string().nullable().optional(),
  })
  .refine((data) => data.key || data.externalUri, {
    error: "Either key or externalUri must be provided",
    path: ["key"],
  });

export interface DocVersionOptions {
  documentId: string;
  organizationId: string;
  key?: string | undefined;
  externalUri?: string | undefined;
  type?: string | undefined;
  contentType?: string | null | undefined;
  fileSize?: number | null | undefined;
  numPages?: number | undefined;
  sheetNames?: Array<string | null> | undefined;
  versionName?: string | null | undefined;
  originalFileName?: string | null | undefined;
}

export const renameDocSchema = z.object({
  documentId: documentIdSchema,
  organizationId: organizationIdSchema,
  name: nameField(),
});

export interface RenameDocOptions {
  documentId: string;
  organizationId: string;
  name: string;
}

export const renameVersionSchema = z.object({
  documentId: documentIdSchema,
  versionId: z.string().min(1),
  organizationId: organizationIdSchema,
  name: nameField(),
});

export interface RenameVersionOptions {
  documentId: string;
  versionId: string;
  organizationId: string;
  name: string;
}

export const restoreVersionSchema = z.object({
  documentId: documentIdSchema,
  versionId: z.string().min(1),
  organizationId: organizationIdSchema,
  expectedRowVersion: z.number().int().positive(),
});

export interface RestoreVersionOptions {
  documentId: string;
  versionId: string;
  organizationId: string;
  expectedRowVersion: number;
}

export type RestoreVersionData = {
  operationId: string | null;
  previousVersionNumber: number;
  targetVersionNumber: number;
  noOp: boolean;
  affectedRoomIds: string[];
};

export const updateDocSettingsSchema = z
  .object({
    documentId: documentIdSchema,
    downloadOnly: z.boolean().optional(),
    viewOrientation: z.enum(["HORIZONTAL", "VERTICAL"]).optional(),
    isAgreement: z.boolean().optional(),
    organizationId: organizationIdSchema,
  })
  .refine(
    (data) =>
      data.downloadOnly !== undefined ||
      data.viewOrientation !== undefined ||
      data.isAgreement !== undefined,
    {
      error:
        "At least one setting (downloadOnly, viewOrientation or isAgreement) must be provided",
    },
  );

export const rerunDocProcessingSchema = z.object({
  versionId: z.string().min(1),
  organizationId: organizationIdSchema,
});

export interface RerunDocProcessingOptions {
  versionId: string;
  organizationId: string;
}
