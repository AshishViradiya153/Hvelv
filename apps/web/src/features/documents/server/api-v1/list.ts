import "server-only";

import { type NextRequest } from "next/server";
import { z } from "zod";

import { type ApiKeyContext } from "@/features/auth/server";
import {
  DOCUMENT_FIELDS_ALLOWED,
  toDocument,
} from "@/features/documents/server/api-v1/schema";
import {
  countDocuments,
  listDocuments,
} from "@/features/documents/server/service/documents.service";
import { extendCursorQuery } from "@/lib/api/cursorPage";
import { expandDocumentEmbeds } from "@/lib/api/expandEmbeds";
import { booleanQuery } from "@/lib/api/queryParams";
import { listV1 } from "@/lib/api/v1Resource";

const SORT_KEY = "documents:createdAt";

export const listQuerySchema = extendCursorQuery({
  dataroomId: z
    .string()
    .min(1)
    .max(100)
    .optional()
    .describe("Filter to documents placed in a dataroom."),
  isArchived: booleanQuery.describe("List archived documents instead."),
});

export async function listDocumentsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  return listV1({
    request,
    context,
    schema: listQuerySchema,
    expandable: ["primaryVersion"],
    fieldsAllowed: DOCUMENT_FIELDS_ALLOWED,
    expand: expandDocumentEmbeds,
    sortKey: SORT_KEY,
    list: (actor, query, page) =>
      listDocuments(actor, {
        isArchived: query.isArchived,
        dataroomId: query.dataroomId,
        take: page.take,
        after: page.after,
        before: page.before,
        order: page.order,
      }),
    count: (actor, query) =>
      countDocuments(actor, {
        isArchived: query.isArchived,
        dataroomId: query.dataroomId,
      }),
    positionOf: (doc) => ({ at: doc.createdAt, id: doc.id }),
    toEntry: toDocument,
  });
}
