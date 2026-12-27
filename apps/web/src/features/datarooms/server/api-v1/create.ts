import "server-only";

import { type NextRequest } from "next/server";
import { z } from "zod";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toDataroom } from "@/features/datarooms/server/api-v1/schema";
import { createDataroom } from "@/features/datarooms/server/datarooms.service";
import { createV1 } from "@/lib/api/v1Resource";

export const createDataroomBodySchema = z
  .object({
    name: z.string().trim().min(1).max(255).describe("Dataroom name."),
    description: z
      .string()
      .max(1000)
      .nullable()
      .optional()
      .describe("Optional description."),
    purposeType: z
      .string()
      .max(100)
      .nullable()
      .optional()
      .describe("Purpose type."),
    customPurpose: z
      .string()
      .max(255)
      .nullable()
      .optional()
      .describe("Custom purpose when type is Other."),
  })
  .strict();

export async function createDataroomV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  return createV1({
    request,
    schema: createDataroomBodySchema,
    create: (body) => createDataroom(actorFromApiKey(context), body),
    toEntry: toDataroom,
    location: (room) => `/api/v1/datarooms/${room.id}`,
  });
}
