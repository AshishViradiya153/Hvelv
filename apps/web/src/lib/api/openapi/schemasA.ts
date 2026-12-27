import { mostVisitedDocumentSchema } from "@/features/analytics/server/api-v1/schema";
import { API_KEY_OWNERS } from "@/features/auth/shared/api-key/schemas";
import { dataroomSchema } from "@/features/datarooms/server/api-v1/schema";
import { documentSchema } from "@/features/documents/server/api-v1/schema";
import { linkSchema } from "@/features/links/server/api-v1/schema";

import "server-only";

import { z } from "zod";

import { cursorPageSchema } from "@/lib/api/cursorPage";

export type Method = "get" | "post" | "patch" | "delete";

export interface RouteResponse {
  description: string;
  /** JSON body schema; declared under `application/json`. */
  schema?: z.core.$ZodType | undefined;
  /** Extra media types the response can carry (file exports, index files). */
  content?:
    Record<string, { schema?: z.core.$ZodType | undefined }> | undefined;
}

export interface RouteEntry {
  method: Method;
  path: string;
  operationId: string;
  description: string;
  bearer: boolean;
  public?: boolean | undefined;
  sessionOnly?: boolean | undefined;
  requireIdempotencyKey?: boolean | undefined;
  conditional?: boolean | undefined;
  query?: z.core.$ZodType | undefined;
  header?: z.core.$ZodType | undefined;
  params?: z.core.$ZodType | undefined;
  body?: z.core.$ZodType | undefined;
  /** Defaults to true when `body` is present. */
  bodyRequired?: boolean | undefined;
  /** Additional request media types (e.g. multipart/form-data). */
  bodyContent?:
    Record<string, { schema?: z.core.$ZodType | undefined }> | undefined;
  responses: Record<string, RouteResponse>;
}

export const embeddedDocumentSchema = z.object({
  id: z.string(),
  name: z.string(),
  pageCount: z.number().int().nullable(),
  fileSize: z.number().int().nullable(),
  downloadOnly: z.boolean(),
  isArchived: z.boolean(),
  viewsCount: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const embeddedDataroomSchema = z.object({
  id: z.string(),
  name: z.string(),
  isArchived: z.boolean(),
  enableQA: z.boolean(),
  purposeType: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const embeddedOwnerSchema = z.object({
  id: z.string(),
  name: z.string(),
  image: z.string().optional(),
});

export const embeddedVersionSchema = z.object({
  id: z.string(),
  versionNumber: z.number().int(),
  versionName: z.string().nullable(),
  type: z.string().nullable(),
  contentType: z.string().nullable(),
  originalFileName: z.string().nullable(),
  fileSize: z.number().int().nullable(),
  pageCount: z.number().int().nullable(),
  isPrimary: z.boolean(),
  processingStatus: z.string(),
  processingError: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const linkExpandedSchema = linkSchema.extend({
  document: embeddedDocumentSchema.nullable().optional(),
  dataroom: embeddedDataroomSchema.nullable().optional(),
});
export const mostVisitedExpandedSchema = mostVisitedDocumentSchema.extend({
  document: embeddedDocumentSchema.nullable().optional(),
});

export const documentExpandedSchema = documentSchema.extend({
  primaryVersion: embeddedVersionSchema.nullable().optional(),
});
export const dataroomExpandedSchema = dataroomSchema.extend({
  owner: embeddedOwnerSchema.nullable().optional(),
});

export const pathId = z.object({ id: z.string().min(1) });

export const versionIdPath = z.object({
  id: z.string().min(1),
  versionId: z.string().min(1),
});

export const versionRestoreResultSchema = z.object({
  operationId: z.string().nullable(),
  previousVersionId: z.string(),
  previousVersionNumber: z.number().int(),
  targetVersionId: z.string(),
  targetVersionNumber: z.number().int(),
  noOp: z.boolean(),
  affectedRoomIds: z.array(z.string()),
  document: z.object({ id: z.string(), name: z.string() }),
});

export const documentVersionSchema = z.object({
  id: z.string(),
  versionNumber: z.number().int(),
  versionName: z.string().nullable(),
  type: z.string().nullable(),
  contentType: z.string().nullable(),
  originalFileName: z.string().nullable(),
  fileSize: z.number().int().nullable(),
  pageCount: z.number().int().nullable(),
  isPrimary: z.boolean(),
  processingStatus: z.string(),
  processingError: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const roomVisitDocsPath = z.object({
  id: z.string().min(1),
  viewId: z.string().min(1),
});

export const deliveryRetryPath = z.object({
  id: z.string().min(1),
  deliveryId: z.string().min(1),
});
export const orgCurrentSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  timezone: z.string().nullable(),
});

export const patchOrgResultSchema = orgCurrentSchema.extend({
  logo: z.string().nullable(),
  description: z.string().nullable(),
  brandUrl: z.string().nullable(),
  socialLinks: z.record(z.string(), z.unknown()).nullable(),
  metadata: z.string().nullable(),
  createdAt: z.string(),
});

export const apiKeySchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  name: z.string(),
  keyPrefix: z.string(),
  role: z.enum(["admin"]),
  dataroomIds: z.array(z.string()).nullable(),
  linkIds: z.array(z.string()).nullable(),
  owner: z
    .enum(API_KEY_OWNERS)
    .describe(
      "`organization` keys outlive their creator; `personal` keys act as them.",
    ),
  expiresAt: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
  ipAllowlist: z.array(z.string()).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export function dataEnvelope<T extends z.core.$ZodType>(schema: T) {
  return z.object({ data: schema });
}

export const FORWARD_ONLY_PAGE_DESCRIPTION =
  "Forward-only cursor pagination: page with `cursor`/`starting_after`; `before`/`ending_before` answer 400 on this list.";

export const BIDIRECTIONAL_PAGE_DESCRIPTION =
  "Cursor pagination: page with `cursor`/`starting_after` or `before`/`ending_before`; `cursor` and `before` must not be combined.";

/** Analytics lists: the cursor page, plus rollups. Most-visited is the one
 * backward-capable list; every other analytics handler is forward-only. */
export function analyticsPageSchema<
  T extends z.core.$ZodType,
  Totals extends z.core.$ZodType,
>(schema: T, totals?: Totals, backward = false) {
  return cursorPageSchema(schema)
    .extend({
      ...(totals ? { totals } : {}),
    })
    .describe(
      backward ? BIDIRECTIONAL_PAGE_DESCRIPTION : FORWARD_ONLY_PAGE_DESCRIPTION,
    );
}

export const errorCatalogEntrySchema = z.object({
  code: z.string(),
  type: z.string(),
  title: z.string(),
  httpStatus: z.number().int(),
  description: z.string(),
  retryable: z.boolean(),
});

export const errorCatalogueSchema = z.object({
  baseUri: z.string(),
  entries: z.array(errorCatalogEntrySchema),
  note: z.string(),
});

export const domainPath = z.object({ domain: z.string().min(1) });

export const domainSchema = z.object({
  id: z.string(),
  slug: z.string(),
  verified: z.boolean(),
  expiredUrl: z.string().nullable(),
  notFoundUrl: z.string().nullable(),
  primary: z.boolean(),
  archived: z.boolean(),
  lastChecked: z.string(),
  organizationId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  txtToken: z.string(),
});

export const domainListItemSchema = domainSchema.extend({
  _count: z.object({ links: z.number().int() }),
});

export const domainsPageSchema = cursorPageSchema(
  domainListItemSchema,
).describe(FORWARD_ONLY_PAGE_DESCRIPTION);

export const createDomainBodySchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(190)
    .describe("Domain name, e.g. docs.example.com"),
  expiredUrl: z.string().nullable().optional(),
  notFoundUrl: z.string().nullable().optional(),
});

export const updateDomainBodySchema = z.object({
  slug: z.string().min(1).max(190).optional(),
  expiredUrl: z.string().nullable().optional(),
  notFoundUrl: z.string().nullable().optional(),
  primary: z.boolean().optional(),
  archived: z.boolean().optional(),
});

export const domainVerificationSchema = z.object({
  status: z.enum([
    "Valid Configuration",
    "Pending Verification",
    "Invalid Configuration",
    "Domain Not Found",
    "Conflicting DNS Records",
    "Unknown Error",
  ]),
  response: z.object({
    apexName: z.string().nullable().optional(),
    configJson: z.unknown().nullable().optional(),
    domainJson: z.unknown().nullable().optional(),
  }),
});

export const domainValidateSchema = z.object({
  status: z.enum(["available", "invalid", "conflict", "has site"]),
});
