import "server-only";

import { z } from "zod";

import { PUBLIC_APP_URL } from "@hvelv/shared/lib/brand";
import {
  asDataroomId,
  asDocumentId,
  dataroomIdSchema,
  documentIdSchema,
} from "@hvelv/shared/lib/ids";

import type { Link } from "@/features/links/server/links.service";
import {
  buildEmbedLinkUrl,
  buildViewerLinkUrl,
} from "@/features/links/shared/viewerUrl.ts";

export const linkSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  linkType: z.string(),
  documentId: documentIdSchema.nullable(),
  dataroomId: dataroomIdSchema.nullable(),
  key: z.string().nullable().describe("Custom slug, if any."),
  domain: z
    .string()
    .nullable()
    .describe("Custom domain the link is served on; null for the app domain."),
  url: z.string().describe("The link to share."),
  enableEmbed: z
    .boolean()
    .describe("Whether the dedicated /embed viewer is enabled for this link."),
  embedUrl: z
    .string()
    .nullable()
    .describe("Embed viewer URL; null unless embedding is enabled."),
  allowDownload: z.boolean(),
  emailProtected: z.boolean(),
  hasPassword: z.boolean(),
  isActive: z.boolean(),
  isArchived: z.boolean(),
  expiresAt: z.string().nullable(),
  viewsCount: z.number().int(),
  tags: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      color: z.string().nullable(),
    }),
  ),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** Typed by `linkSchema`, so the documented shape and the response cannot drift. */
export function toLink(link: Link): z.infer<typeof linkSchema> {
  return {
    id: link.id,
    name: link.name,
    linkType: link.linkType,
    documentId: link.documentId ? asDocumentId(link.documentId) : null,
    dataroomId: link.dataRoomId ? asDataroomId(link.dataRoomId) : null,
    key: link.key,
    domain: link.domainSlug,
    url: buildViewerLinkUrl(link, PUBLIC_APP_URL),
    enableEmbed: link.enableEmbed,
    embedUrl: link.enableEmbed ? buildEmbedLinkUrl(link, PUBLIC_APP_URL) : null,
    allowDownload: link.allowDownload ?? false,
    emailProtected: link.emailProtected,
    hasPassword: link.hasPassword,
    isActive: link.isActive,
    isArchived: link.isArchived,
    expiresAt: link.expiresAt?.toISOString() ?? null,
    viewsCount: link.viewsCount,
    tags: link.tags,
    createdAt: link.createdAt.toISOString(),
    updatedAt: link.updatedAt.toISOString(),
  };
}

/** Fields the v1 API documents, in stable order. */
export const LINK_FIELDS_ALLOWED = [
  "id",
  "name",
  "linkType",
  "documentId",
  "dataroomId",
  "key",
  "domain",
  "url",
  "enableEmbed",
  "embedUrl",
  "allowDownload",
  "emailProtected",
  "hasPassword",
  "isActive",
  "isArchived",
  "expiresAt",
  "viewsCount",
  "tags",
  "createdAt",
  "updatedAt",
  "document",
  "dataroom",
] as const;
