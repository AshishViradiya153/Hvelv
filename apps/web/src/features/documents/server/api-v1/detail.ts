import "server-only";

import { type NextRequest } from "next/server";

import { type ApiKeyContext } from "@/features/auth/server";
import {
  DOCUMENT_FIELDS_ALLOWED,
  toDocument,
} from "@/features/documents/server/api-v1/schema";
import { findDocument } from "@/features/documents/server/service/documents.service";
import { expandDocumentEmbeds } from "@/lib/api/expandEmbeds";
import { type RouteParams } from "@/lib/api/routeParams";
import { VERSIONED } from "@/lib/api/rowVersion";
import { getDetailV1 } from "@/lib/api/v1Resource";

export async function getDocumentV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return getDetailV1({
    request,
    context,
    params,
    table: VERSIONED.document,
    notFoundMessage: "Not found",
    find: (actor, id) => findDocument(actor, id),
    expandable: ["primaryVersion"],
    fieldsAllowed: DOCUMENT_FIELDS_ALLOWED,
    expand: expandDocumentEmbeds,
    toEntry: toDocument,
  });
}
