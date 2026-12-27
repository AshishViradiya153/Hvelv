import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_KINDS,
} from "@/features/notifications/shared/kinds";

import "server-only";

import { z } from "zod";

import { dataEnvelope } from "./schemasA";
import { offsetPageQueryFields } from "./schemasB";

export const notificationFeedRowSchema = z.object({
  id: z.string(),
  kind: z.enum(NOTIFICATION_KINDS),
  body: z.string().nullable(),
  deepLink: z.string().nullable(),
  subscriptionKey: z.string().nullable(),
  count: z.number().int(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});

export const notificationsListQuerySchema = z
  .object({
    cursorCreatedAt: z.iso
      .datetime()
      .optional()
      .describe("Cursor `createdAt` from the previous page's `nextCursor`."),
    cursorId: z
      .string()
      .optional()
      .describe("Cursor id from the previous page's `nextCursor`."),
    cursorSig: z
      .string()
      .optional()
      .describe(
        "Cursor signature from the previous page's `nextCursor`. Required whenever `cursorCreatedAt` and `cursorId` are sent; a partial cursor is rejected.",
      ),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(50)
      .optional()
      .describe("Items per page, 1-50."),
    category: z
      .array(z.enum(NOTIFICATION_CATEGORIES))
      .optional()
      .describe("Repeatable or comma-separated categories."),
    unreadOnly: z.enum(["true", "false"]).optional(),
    since: z.iso
      .datetime()
      .optional()
      .describe("ISO-8601 lower bound on notification creation time."),
  })
  // JSON Schema (and the generated SDK docs) cannot express optionality per
  // field: the three cursor fields are required together or absent together.
  .meta({
    dependentRequired: {
      cursorCreatedAt: ["cursorId", "cursorSig"],
      cursorId: ["cursorCreatedAt", "cursorSig"],
      cursorSig: ["cursorCreatedAt", "cursorId"],
    },
  });

export const notificationPreferencesResponseSchema = dataEnvelope(
  z.object({
    preferences: z.array(
      z.object({
        kind: z.enum(NOTIFICATION_KINDS),
        inApp: z.boolean(),
        email: z.boolean(),
      }),
    ),
    kinds: z.array(
      z.object({
        kind: z.enum(NOTIFICATION_KINDS),
        category: z.enum(NOTIFICATION_CATEGORIES),
      }),
    ),
  }),
);

export const notificationsListResponseSchema = dataEnvelope(
  z.object({
    rows: z.array(notificationFeedRowSchema),
    nextCursor: z
      .object({
        createdAt: z.string(),
        id: z.string(),
        sig: z.string(),
      })
      .nullable()
      .describe(
        "Pass `cursorCreatedAt`/`cursorId`/`cursorSig` to fetch the next page; null on the last page. Forward-only.",
      ),
  }),
);

export const watermarkConfigsResponseSchema = dataEnvelope(
  z.object({
    watermarkConfigs: z.array(z.looseObject({ id: z.string() })),
    total: z.number().int(),
    etag: z.string(),
  }),
);

export const inviteSettingsResponseSchema = dataEnvelope(
  z.looseObject({
    requireApproval: z.boolean().optional(),
  }),
);

export const workbenchLabelsResponseSchema = dataEnvelope(
  z.object({
    labels: z.record(
      z.string(),
      z.looseObject({ name: z.string().optional() }),
    ),
  }),
);

export const workbenchLabelsQuerySchema = z.object({
  dataroomId: z.string().optional(),
  documentIds: z.string().optional(),
  folderIds: z.string().optional(),
  linkIds: z.string().optional(),
});

export const contentListResponseSchema = dataEnvelope(
  z.object({
    items: z.array(z.looseObject({ nodeId: z.string() })),
    total: z.number().int(),
    reachableTotal: z.number().int().optional(),
    pageCount: z.number().int(),
    servedPage: z.number().int(),
  }),
);

export const agreementListItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  isArchived: z.boolean(),
  primaryProcessingStatus: z.string().nullable(),
  document: z
    .object({
      id: z.string(),
      name: z.string(),
      type: z.string().nullable(),
      contentType: z.string().nullable(),
    })
    .nullable(),
  _count: z.object({ links: z.number().int() }),
});

export const agreementsListResponseSchema = dataEnvelope(
  z.object({
    agreements: z.array(agreementListItemSchema),
    total: z.number().int(),
    pageCount: z.number().int(),
    servedPage: z.number().int(),
  }),
);

export const agreementOptionsResponseSchema = dataEnvelope(
  z.object({
    agreements: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        createdAt: z.string(),
        updatedAt: z.string(),
        isArchived: z.boolean(),
        type: z.string().nullable(),
        contentType: z.string().nullable(),
      }),
    ),
  }),
);

export const agreementOptionsQuerySchema = z.object({
  search: z.string().optional(),
  includeIds: z
    .string()
    .optional()
    .describe("Comma-separated agreement ids to always include."),
});

export const agreementsQuerySchema = z.object({
  ...offsetPageQueryFields,
  includeAgreementIds: z
    .string()
    .optional()
    .describe("Comma-separated agreement ids to fetch directly."),
  isArchived: z.enum(["true", "false", "1", "0"]).optional(),
  name: z.string().optional(),
  agCf: z.string().optional().describe("Created-from date filter (ISO)."),
  agCt: z.string().optional().describe("Created-to date filter (ISO)."),
  agOwn: z.string().optional().describe("Owner user id filter."),
  agHl: z
    .enum(["true", "false", "1", "0"])
    .optional()
    .describe("Only agreements with links."),
  sort: z.string().optional(),
  timezone: z.string().optional(),
});

export const agreementAcceptanceItemSchema = z.object({
  id: z.string(),
  viewerName: z.string().nullable(),
  viewerEmail: z.string().nullable(),
  acceptedAt: z.string(),
  linkId: z.string().nullable(),
  linkName: z.string().nullable(),
  viewId: z.string(),
  dataRoomId: z.string().nullable(),
  dataRoomName: z.string().nullable(),
  agreementDocumentId: z.string(),
  agreementDocumentName: z.string().nullable(),
  documentVersionId: z.string(),
  versionNumber: z.number().int(),
});

export const agreementAcceptancesResponseSchema = dataEnvelope(
  z.object({
    acceptances: z.array(agreementAcceptanceItemSchema),
    total: z.number().int(),
    pageCount: z.number().int(),
    servedPage: z.number().int(),
    nextCursor: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Cursor mode only; forward-only (`starting_after`). Absent in offset mode.",
      ),
  }),
);

export const agreementAcceptancesQuerySchema = z.object({
  ...offsetPageQueryFields,
  cursor: z
    .string()
    .optional()
    .describe("Signed cursor from the previous `nextCursor`."),
  starting_after: z.string().optional().describe("Alias for `cursor`."),
  before: z
    .string()
    .optional()
    .describe("Unsupported on this list; answers 400."),
  ending_before: z
    .string()
    .optional()
    .describe("Unsupported on this list; answers 400."),
});

export const dataroomNodesTreeQuerySchema = z.object({
  all: z
    .literal("1")
    .optional()
    .describe("Return the full nested tree instead of one level."),
  parentId: z
    .string()
    .optional()
    .describe("Parent folder for one level; `root` = top level."),
  activeFilter: z.enum(["organization", "deleted"]).optional(),
  tagId: z
    .string()
    .optional()
    .describe("Comma-separated tag ids (repeatable)."),
  excludeFolderIds: z
    .string()
    .optional()
    .describe("Comma-separated folder ids to exclude with their subtrees."),
});

export const invitationCampaignItemFields = {
  id: z.string(),
  recipientCount: z.number().int(),
  pendingRecipientCount: z.number().int(),
  scheduledAt: z.string().nullable(),
  sentAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
};

export const linkInvitationCampaignsResponseSchema = dataEnvelope(
  z.object({
    pending: z.array(
      z.object({
        ...invitationCampaignItemFields,
        status: z.enum(["DRAFT", "SCHEDULED"]),
      }),
    ),
    history: z.array(
      z.object({
        ...invitationCampaignItemFields,
        status: z.enum(["SENDING", "SENT", "PARTIAL_FAILURE", "CANCELLED"]),
      }),
    ),
    historyNextCursor: z.string().optional(),
  }),
);
