import "server-only";

import { z } from "zod";

import {
  dataroomIdSchema,
  documentIdSchema,
  linkIdSchema,
  userIdSchema,
} from "@hvelv/shared/lib/ids";

const baseAuthFields = {
  linkId: linkIdSchema,
  email: z.string().max(320).optional().nullable(),
  password: z.string().max(1024).optional(),
  name: z.string().max(255).optional(),
  preview: z.boolean().optional(),
  previewToken: z.string().max(2048).optional(),
  code: z.string().max(64).optional(),
  token: z.string().max(4096).optional(),
  invite: z.string().max(4096).optional(),
} as const;

const viewRequestSchema = z.object({
  ...baseAuthFields,
  documentId: documentIdSchema.optional().nullable(),
  dataRoomId: dataroomIdSchema.optional().nullable(),
  userId: userIdSchema.optional().nullable(),
});

export type ViewRequestInput = z.infer<typeof viewRequestSchema>;

const dataroomViewRequestSchema = z.object({
  ...baseAuthFields,
  dataRoomId: dataroomIdSchema,
  viewType: z.literal("DATAROOM_VIEW").optional().default("DATAROOM_VIEW"),
  userId: userIdSchema.optional().nullable(),
});

export type DataroomViewRequestInput = z.infer<
  typeof dataroomViewRequestSchema
>;

export function parseViewRequest(
  body: unknown,
): { ok: true; data: ViewRequestInput } | { ok: false; error: string } {
  const res = viewRequestSchema.safeParse(body);
  if (res.success) return { ok: true, data: res.data };
  return {
    ok: false,
    error: res.error.issues[0]?.message ?? "Invalid input",
  };
}

export function parseDataroomViewRequest(
  body: unknown,
): { ok: true; data: DataroomViewRequestInput } | { ok: false; error: string } {
  const res = dataroomViewRequestSchema.safeParse(body);
  if (res.success) return { ok: true, data: res.data };
  return {
    ok: false,
    error: res.error.issues[0]?.message ?? "Invalid input",
  };
}
