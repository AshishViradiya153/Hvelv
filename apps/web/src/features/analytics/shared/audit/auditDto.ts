import { z } from "zod";

import type { PageMeta } from "@hvelv/shared/api/pagination";

import {
  AUDIT_TARGET_TYPES,
  type AuditTargetType,
} from "@/features/analytics/shared/audit/auditLogTypes.ts";
import {
  apiPageSchema,
  pageCountFor,
} from "@/features/analytics/shared/dataroom/reads/apiPage.ts";
import type { JsonObject, JsonValue } from "@/lib/types/jsonValue";

/** Wire DTOs for the dataroom audit log, shared by client and server. */
export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  dataroomId?: string | undefined;
  actorId: string;
  actorType: string;
  actorName: string;
  targets: Array<{
    type: AuditTargetType;
    id: string;
    metadata?: JsonObject | undefined;
  }> | null;
  metadata: JsonObject | null;
  viewId: string | null;
  isEmailVerified: boolean;
  isAgreementAccepted: boolean;
}

export interface AuditLogFilterOption {
  value: string;
  label: string;
}

export interface AuditLogs extends PageMeta {
  data: AuditLogEntry[];
  nextCursor?: string | undefined;
  actionOptions?: AuditLogFilterOption[] | undefined;
  /** Delta mode only: more rows exist beyond this window; `total` is then a lower bound. */
  truncated?: boolean | undefined;
}

export interface AuditViewer {
  viewId: string;
  viewerId: string | null;
  viewerName: string | null;
  viewerEmail: string | null;
  visitedAt: string;
  isInternal: boolean;
  isEmailVerified: boolean;
  action: string;
  targetName: string | null;
  targetType: string | null;
  targetId: string | null;
  isAgreementAccepted: boolean;
}

export interface AuditViewers extends PageMeta {
  data: AuditViewer[];
  nextCursor?: string | undefined;
}

const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

const auditLogFilterOptionSchema = z.object({
  value: z.string(),
  label: z.string(),
});

export const auditLogEntrySchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  action: z.string(),
  dataroomId: z.string().optional(),
  actorId: z.string(),
  actorType: z.string(),
  actorName: z.string(),
  targets: z
    .array(
      z.object({
        type: z.enum(AUDIT_TARGET_TYPES),
        id: z.string(),
        metadata: z.record(z.string(), jsonValueSchema).optional(),
      }),
    )
    .nullable(),
  metadata: z.record(z.string(), jsonValueSchema).nullable(),
  viewId: z.string().nullable(),
  isEmailVerified: z.boolean(),
  isAgreementAccepted: z.boolean(),
});

export const auditLogsSchema = z.object({
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
  data: z.array(auditLogEntrySchema),
  nextCursor: z.string().optional(),
  actionOptions: z.array(auditLogFilterOptionSchema).optional(),
  truncated: z.boolean().optional(),
});

export const auditViewerSchema = z.object({
  viewId: z.string(),
  viewerId: z.string().nullable(),
  viewerName: z.string().nullable(),
  viewerEmail: z.string().nullable(),
  visitedAt: z.string(),
  isInternal: z.boolean(),
  isEmailVerified: z.boolean(),
  action: z.string(),
  targetName: z.string().nullable(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  isAgreementAccepted: z.boolean(),
});

export const auditViewersPageSchema = apiPageSchema(auditViewerSchema);

/** Wire page → dashboard page meta; the envelope has no page/pageCount,
 * so the request URL supplies them. */
export function auditViewersSchema(meta: { page: number; perPage: number }) {
  return auditViewersPageSchema.transform((page): AuditViewers => {
    const total = page.totalCount ?? page.data.length;
    return {
      data: page.data,
      nextCursor: page.pageInfo.endCursor ?? undefined,
      total,
      pageCount: pageCountFor(total, meta.perPage),
      servedPage: meta.page,
    };
  });
}
