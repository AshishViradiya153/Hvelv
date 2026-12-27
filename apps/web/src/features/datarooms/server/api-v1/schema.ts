import "server-only";

import { z } from "zod";

import type { Dataroom } from "@/features/datarooms/server/datarooms.service";

export const dataroomSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  isArchived: z.boolean(),
  enableQA: z.boolean(),
  roomOnlyUploads: z.boolean(),
  purposeType: z.string().nullable(),
  customPurpose: z.string().nullable(),
  documentCount: z.number().int(),
  folderCount: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export function toDataroom(room: Dataroom) {
  return {
    id: room.id,
    name: room.name,
    description: room.description,
    isArchived: room.isArchived,
    enableQA: room.enableQA,
    roomOnlyUploads: room.roomOnlyUploads,
    purposeType: room.purposeType,
    customPurpose: room.customPurpose,
    documentCount: room.documentCount,
    folderCount: room.folderCount,
    createdAt: room.createdAt.toISOString(),
    updatedAt: room.updatedAt.toISOString(),
  };
}

export const DATAROOM_FIELDS_ALLOWED = [
  "id",
  "name",
  "description",
  "isArchived",
  "enableQA",
  "roomOnlyUploads",
  "purposeType",
  "customPurpose",
  "documentCount",
  "folderCount",
  "createdAt",
  "updatedAt",
  "owner",
] as const;
