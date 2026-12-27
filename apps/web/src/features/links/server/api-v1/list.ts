import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import {
  LINK_FIELDS_ALLOWED,
  toLink,
} from "@/features/links/server/api-v1/schema";
import { listLinks, type Link } from "@/features/links/server/links.service";
import { extendCursorQuery } from "@/lib/api/cursorPage";
import { expandLinkEmbeds } from "@/lib/api/expandEmbeds";
import { booleanQuery } from "@/lib/api/queryParams";
import { listV1 } from "@/lib/api/v1Resource";

const SORT_KEY = "links:createdAt";

export const listQuerySchema = extendCursorQuery({
  dataroomId: z.uuid().optional().describe("Filter to a dataroom."),
  documentId: z.uuid().optional().describe("Filter to a document."),
  linkType: z
    .enum([
      "DOCUMENT_LINK",
      "DOCUMENT_PERSONAL_LINK",
      "DATAROOM_LINK",
      "FILE_REQUEST_LINK",
    ])
    .optional(),
  isArchived: booleanQuery.describe("List archived links instead."),
});

export async function listLinksV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  // Dashboard offset mode: only the session transport returns the
  // offset envelope (fat rows + totals) the dashboard lists paginate with.
  if (context.transport === "session") {
    const { listLinksCore } = await import("@/lib/api/handlers/links/handlers");
    return NextResponse.json({
      data: await listLinksCore(request, {
        organizationId: context.organizationId,
        organizationTimezone: context.organization.timezone,
        actor: actorFromApiKey(context),
      }),
    });
  }
  return listV1({
    request,
    context,
    schema: listQuerySchema,
    expandable: ["document", "dataroom"],
    fieldsAllowed: LINK_FIELDS_ALLOWED,
    expand: expandLinkEmbeds,
    sortKey: SORT_KEY,
    list: async (actor, query, page) =>
      (
        await listLinks(actor, {
          dataRoomId: query.dataroomId,
          documentId: query.documentId,
          linkType: query.linkType ? [query.linkType] : undefined,
          isArchived: query.isArchived,
          take: page.take,
          after: page.after,
          before: page.before,
          order: page.order,
        })
      ).links,
    count: async (actor, query) =>
      (
        await listLinks(actor, {
          dataRoomId: query.dataroomId,
          documentId: query.documentId,
          linkType: query.linkType ? [query.linkType] : undefined,
          isArchived: query.isArchived,
          page: 1,
          perPage: 1,
          countOnly: true,
        })
      ).total,
    positionOf: (link) => ({ at: link.createdAt, id: link.id }),
    toEntry: (link) =>
      toLink({
        id: link.id,
        name: link.name,
        linkType: link.linkType as Link["linkType"],
        documentId: link.documentId,
        dataRoomId: link.dataRoomId,
        key: link.key,
        domainSlug: link.domain?.slug ?? null,
        allowDownload: link.allowDownload,
        emailProtected: link.emailProtected,
        hasPassword: link.hasPassword,
        enableEmbed: link.enableEmbed,
        isActive: link.isActive,
        isArchived: link.isArchived,
        expiresAt: link.expiresAt,
        viewsCount: link._count.views,
        tags: link.tags,
        createdAt: link.createdAt,
        updatedAt: link.updatedAt,
      }),
  });
}
