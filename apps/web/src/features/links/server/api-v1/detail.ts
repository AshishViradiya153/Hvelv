import "server-only";

import { type NextRequest } from "next/server";

import { type ApiKeyContext } from "@/features/auth/server";
import {
  LINK_FIELDS_ALLOWED,
  toLink,
} from "@/features/links/server/api-v1/schema";
import { findLink } from "@/features/links/server/links.service";
import { expandLinkEmbeds } from "@/lib/api/expandEmbeds";
import { type RouteParams } from "@/lib/api/routeParams";
import { VERSIONED } from "@/lib/api/rowVersion";
import { getDetailV1 } from "@/lib/api/v1Resource";

export async function getLinkV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  // 404 covers missing + cross-org (no oracle).
  return getDetailV1({
    request,
    context,
    params,
    table: VERSIONED.link,
    notFoundMessage: "Not found",
    find: (actor, id) => findLink(actor, id),
    expandable: ["document", "dataroom"],
    fieldsAllowed: LINK_FIELDS_ALLOWED,
    expand: expandLinkEmbeds,
    toEntry: toLink,
  });
}
