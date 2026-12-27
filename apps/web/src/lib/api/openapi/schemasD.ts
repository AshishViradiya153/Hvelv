import "server-only";

import { z } from "zod";

import { permissionGridEntrySchema } from "@hvelv/shared/api/schemas/groups";

import { dataEnvelope } from "./schemasA";
import { offsetPageQueryFields } from "./schemasB";

export const organizationMemberUserSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string(),
  image: z.string().nullable(),
});

export const organizationMemberSchema = z.object({
  id: z.string(),
  userId: z.string(),
  role: z.enum(["owner", "admin", "member"]),
  createdAt: z.string(),
  user: organizationMemberUserSchema,
});

export const dataroomAccessResponseSchema = z.object({
  members: z.array(
    organizationMemberSchema.extend({
      hasAccess: z.boolean(),
      excluded: z.boolean(),
    }),
  ),
  total: z.number().int(),
  pageCount: z.number().int(),
  servedPage: z.number().int(),
});

export const dataroomAccessQuerySchema = z.object({
  ...offsetPageQueryFields,
  sort: z.string().optional(),
  user: z.string().optional().describe("Name/email search."),
  role: z
    .array(z.enum(["owner", "admin", "member"]))
    .optional()
    .describe("Repeatable or comma-separated roles."),
  access: z
    .array(z.string())
    .optional()
    .describe("Repeatable access filter (`true`/`false`)."),
});

/** Inline handler schema (`updateAccessBodySchema` in the access handler). */
export const dataroomAccessUpdateBodySchema = z.object({
  userId: z.uuid(),
  action: z.enum(["exclude", "restore"]),
});

export const dataroomAccessUpdateResponseSchema = z.object({
  success: z.literal(true),
});

const roomNodeBaseSchema = z.object({
  id: z.string(),
  name: z.string(),
  parent_id: z.string().nullable(),
  dataroom_id: z.string(),
  node_type: z.string(),
});

export const roomNodeCreatedResponseSchema = dataEnvelope(
  roomNodeBaseSchema.extend({
    created_at: z.string(),
    updated_at: z.string(),
  }),
);

export const roomNodeMutationResponseSchema = dataEnvelope(
  roomNodeBaseSchema.extend({
    document_id: z.string().nullable().optional(),
  }),
);

export const roomNodeTrashResponseSchema = dataEnvelope(
  z.object({
    id: z.string(),
    deleted: z.literal(true),
    trashedFolderIds: z.array(z.string()),
  }),
);

export const roomNodeRebalanceResponseSchema = dataEnvelope(
  z.object({ ok: z.literal(true) }),
);

/** The room breadcrumb endpoint predates the data envelope. */
export const roomBreadcrumbsResponseSchema = z.object({
  folders: z.array(z.object({ id: z.string().nullable(), name: z.string() })),
});

export const filterOptionSchema = z.object({
  value: z.string(),
  label: z.string(),
});

export const filterOptionsResponseSchema = dataEnvelope(
  z.object({ options: z.array(filterOptionSchema) }),
);

export const dataroomDetailResponseSchema = dataEnvelope(
  z.object({
    id: z.string(),
    name: z.string(),
    description: z.string().nullable(),
    organizationId: z.string(),
    isArchived: z.boolean(),
    enableQA: z.boolean(),
    roomOnlyUploads: z.boolean(),
    purposeType: z.string().nullable(),
    customPurpose: z.string().nullable(),
    tags: z.array(z.string()),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
);

export const dataroomLinkPermissionsResponseSchema = dataEnvelope(
  z.object({
    folders: z.array(permissionGridEntrySchema),
    documents: z.array(
      permissionGridEntrySchema.extend({ locationCount: z.number().int() }),
    ),
  }),
);

export const addDataroomDocumentsResponseSchema = dataEnvelope(
  z.object({
    added: z.number().int(),
    data_room_id: z.string(),
    document_ids: z.array(z.string()),
  }),
);

export const documentVersionNumberPath = z.object({
  id: z.string().min(1),
  versionNumber: z.string().min(1),
});

export const coreMetricsSchema = z.object({
  totalViews: z.number(),
  avgCompletionPercentage: z.number(),
  avgDurationMinutes: z.number(),
  avgDurationSeconds: z.number().optional(),
  totalViewTimeSeconds: z.number(),
  aggregatedVersions: z.array(z.number()).optional(),
  bouncedViews: z.number().optional(),
  engagementRate: z.number().optional(),
});

export const avgPageDurationRowSchema = z.object({
  pageNumber: z.string(),
  versionNumber: z.number(),
  sumDuration: z.number(),
  viewCount: z.number(),
});

export const documentVersionAnalyticsResponseSchema = dataEnvelope(
  z.object({
    coreMetrics: coreMetricsSchema,
    pageDuration: z.array(avgPageDurationRowSchema),
  }),
);

export const viewsOverTimeSchema = z.object({
  series: z.array(
    z.object({
      bucket: z.string(),
      views: z.number(),
      visitors: z.number(),
      newVisitors: z.number(),
      returningVisitors: z.number(),
    }),
  ),
  granularity: z.enum(["day", "week", "month"]),
  totalViews: z.number(),
});

const documentPageSchema = z.object({
  pageNumber: z.number(),
  url: z.string().nullable(),
  metadata: z.unknown(),
});

export const documentPagesResponseSchema = dataEnvelope(
  z.union([
    z.object({
      documentId: z.string(),
      documentVersionId: z.string().nullable(),
      processingStatus: z.string().nullable(),
      processingError: z.string().nullable(),
      hasPages: z.boolean(),
      pageCount: z.number().nullable(),
      pages: z.array(documentPageSchema),
      offset: z.number(),
      limit: z.number(),
      hasMore: z.boolean(),
    }),
    z.object({
      pageCount: z.number().nullable(),
      hasPages: z.boolean(),
      hasMore: z.boolean(),
      pages: z.array(documentPageSchema),
    }),
    z.object({ pages: z.array(documentPageSchema) }),
  ]),
);

export const documentPagesQuerySchema = z.object({
  offset: z.coerce.number().int().min(0).max(10_000).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  fields: z
    .enum(["full", "pagesMeta", "pagesOnly", "pages_meta", "pages_only"])
    .optional(),
  versionNumber: z.coerce.number().int().min(1).optional(),
  includePageMetadata: z.boolean().optional(),
});

export const documentAnalyticsQuerySchema = z.object({
  dataroomId: z.string().optional(),
  groupId: z.string().optional(),
  linkId: z.string().optional(),
  timezone: z.string().optional(),
  since: z.string().optional(),
  until: z.string().optional(),
  versionNumbers: z
    .string()
    .optional()
    .describe(
      "Comma-separated version numbers where the endpoint aggregates versions.",
    ),
  excludeInternal: z
    .enum(["true", "1", "false", "0"])
    .optional()
    .describe("Exclude internal viewers where supported."),
  granularity: z
    .enum(["day", "week", "month"])
    .optional()
    .describe("Time-series bucket size where supported."),
  bucketSize: z.coerce.number().int().min(1).optional(),
  search: z.string().optional().describe("Viewer search where supported."),
});

export const documentEngagedViewersQuerySchema =
  documentAnalyticsQuerySchema.extend({
    versionNumbers: z
      .string()
      .min(1)
      .describe("Comma-separated version numbers."),
  });

export const documentViewerViewIdsQuerySchema =
  documentAnalyticsQuerySchema.extend({
    viewerEmails: z
      .array(z.string())
      .optional()
      .describe("Repeatable or comma-separated viewer emails."),
    daVo: z
      .enum(["1", "0"])
      .optional()
      .describe("`1` keeps verified viewers (API key `daVo`)."),
  });

export const documentAcceptancesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  perPage: z.coerce.number().int().min(1).max(100).optional(),
  cursor: z.string().min(1).optional(),
  starting_after: z.string().min(1).optional(),
  before: z.string().min(1).optional(),
  ending_before: z.string().min(1).optional(),
});

export const documentAcceptancesResponseSchema = dataEnvelope(
  z.object({
    acceptances: z.array(
      z.object({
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
        versionNumber: z.number(),
      }),
    ),
    total: z.number(),
    pageCount: z.number(),
    servedPage: z.number(),
    nextCursor: z.string().nullable().optional(),
  }),
);

export const documentVisitRoomsResponseSchema = dataEnvelope(
  z.object({
    rooms: z.array(z.object({ id: z.string(), name: z.string() })),
  }),
);

export const documentDetailResponseSchema = dataEnvelope(
  z.object({
    id: z.string(),
    nodeId: z.string().nullable().optional(),
    name: z.string(),
    description: z.string().nullable(),
    type: z.string().nullable(),
    contentType: z.string().nullable(),
    createdAt: z.string(),
    pageCount: z.number().nullable(),
    fileSize: z.number().nullable(),
    downloadOnly: z.boolean(),
    viewOrientation: z.enum(["HORIZONTAL", "VERTICAL"]),
    metadata: z.unknown(),
    isAgreement: z.boolean(),
    isArchived: z.boolean(),
    rowVersion: z.number(),
    agreementLinksCount: z.number(),
    libraryVisible: z.boolean(),
    parentId: z.string().nullable(),
    tagIds: z.array(z.string()),
    datarooms: z.array(z.object({ id: z.string(), name: z.string() })),
    versions: z
      .array(z.object({ id: z.string(), versionNumber: z.number() }))
      .optional(),
    processing: z
      .object({
        versionId: z.string().nullable(),
        shouldShow: z.boolean(),
        failed: z.boolean(),
        failedTerminal: z.boolean(),
      })
      .optional(),
  }),
);

export const documentsByIdsResponseSchema = dataEnvelope(
  z.object({
    documents: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        contentType: z.string().nullable(),
      }),
    ),
  }),
);

export const bulkCreateDocumentsResponseSchema = dataEnvelope(
  z.object({
    created: z.array(
      z.object({
        clientFileId: z.string(),
        id: z.string(),
        name: z.string(),
        parentId: z.string().nullable(),
      }),
    ),
    failed: z.array(
      z.object({
        clientFileId: z.string(),
        name: z.string(),
        error: z.string(),
      }),
    ),
  }),
);

const linkInvitationStatusSchema = z.enum([
  "DRAFT",
  "SCHEDULED",
  "SENDING",
  "SENT",
  "PARTIAL_FAILURE",
  "CANCELLED",
]);

export const linkInvitationListResponseSchema = dataEnvelope(
  z.object({
    recipients: z.array(
      z.object({
        id: z.string(),
        recipientEmail: z.string(),
        status: z.enum([
          "PENDING",
          "SENT",
          "CLICKED",
          "VIEWED",
          "UPLOADED",
          "REVOKED",
          "EXPIRED",
        ]),
        sentAt: z.string().nullable(),
        lastResentAt: z.string().nullable(),
        firstViewedAt: z.string().nullable(),
        resendCount: z.number(),
        campaign: z.object({
          id: z.string(),
          status: linkInvitationStatusSchema,
        }),
      }),
    ),
    nextCursor: z.string().optional(),
  }),
);

export const linkInvitationCampaignResponseSchema = dataEnvelope(
  z.object({
    id: z.string(),
    subject: z.string(),
    customMessage: z.string().nullable(),
    templateId: z.string().nullable(),
    distributionMode: z.enum(["SINGLE_LINK", "PER_RECIPIENT_LINK"]),
    sendCopyToSender: z.boolean(),
    status: linkInvitationStatusSchema,
    scheduledAt: z.string().nullable(),
    recipientEmails: z.array(z.string()),
  }),
);

export const linkSlugAvailabilityResponseSchema = dataEnvelope(
  z.object({ available: z.boolean(), error: z.string().nullable() }),
);

export const linkViewsCountResponseSchema = dataEnvelope(
  z.record(z.string(), z.number()),
);

export const linkCustomFieldResponseEntrySchema = z.object({
  viewId: z.string(),
  viewerName: z.string().nullable(),
  viewerEmail: z.string().nullable(),
  viewedAt: z.string(),
  submittedAt: z.string().optional(),
  responses: z.array(
    z.object({
      identifier: z.string(),
      label: z.string(),
      response: z.string(),
    }),
  ),
});

export const linkCustomFieldResponsesResponseSchema = dataEnvelope(
  z.object({
    responses: z.array(linkCustomFieldResponseEntrySchema),
    total: z.number(),
  }),
);

export const linkCustomFieldResponseSchema = dataEnvelope(
  linkCustomFieldResponseEntrySchema.extend({ submittedAt: z.string() }),
);

export const invitationTemplateMetaSchema = z.object({
  id: z.string(),
  name: z.string(),
  linkTypeContext: z.enum(["DOCUMENT", "DATAROOM", "FILE_REQUEST"]).nullable(),
  isDefault: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const invitationTemplateSchema = invitationTemplateMetaSchema.extend({
  subject: z.string(),
  body: z.string(),
});

export const linkInvitationTemplatesResponseSchema = dataEnvelope(
  z.object({
    templates: z.array(
      z.union([invitationTemplateMetaSchema, invitationTemplateSchema]),
    ),
  }),
);

export const linkInvitationTemplateResponseSchema = dataEnvelope(
  invitationTemplateSchema,
);

export const linkDetailResponseSchema = dataEnvelope(
  z.object({
    id: z.string(),
    name: z.string().nullable(),
    description: z.string().nullable(),
    key: z.string().nullable(),
    domainId: z.string().nullable(),
    domain: z.object({ slug: z.string() }).nullable(),
    linkType: z.string(),
    expiresAt: z.string().nullable(),
    emailProtected: z.boolean(),
    emailAuthenticated: z.boolean(),
    allowDownload: z.boolean().nullable(),
    hasPassword: z.boolean(),
    enableScreenshotProtection: z.boolean().nullable(),
    enableScreenFencing: z.boolean().nullable(),
    enableWatermark: z.boolean().nullable(),
    enableAgreement: z.boolean().nullable(),
    enableEmbed: z.boolean(),
    enableNotification: z.boolean().nullable(),
    isActive: z.boolean(),
    isArchived: z.boolean(),
    createdAt: z.string(),
    updatedAt: z.string(),
    documentId: z.string().nullable(),
    dataRoomId: z.string().nullable(),
    groupId: z.string().nullable(),
    audienceType: z.string(),
    group: z.object({ id: z.string(), name: z.string() }).nullable(),
    tags: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        color: z.string().nullable(),
      }),
    ),
    _count: z.object({ views: z.number(), invitationCampaigns: z.number() }),
    document: z
      .object({
        id: z.string(),
        name: z.string(),
        type: z.string().nullable(),
        contentType: z.string().nullable(),
        downloadOnly: z.boolean(),
      })
      .nullable(),
    dataroom: z.object({ id: z.string(), name: z.string() }).nullable(),
    allowList: z.array(z.string()),
    denyList: z.array(z.string()),
    allowListCount: z.number(),
    denyListCount: z.number(),
  }),
);

export const viewIdPath = z.object({ viewId: z.string().min(1) });

export const viewAnalyticsQuerySchema = z.object({
  linkId: z.string().optional(),
  documentId: z.string().optional(),
  timezone: z.string().optional(),
  since: z.string().optional(),
  until: z.string().optional(),
});

export const contentListQuerySchema = z.object({
  include: z
    .string()
    .optional()
    .describe("Optional related payloads; invalid values are a 400."),
  space: z.enum(["personal", "library"]).optional(),
  activeFilter: z.enum(["organization", "deleted"]).optional(),
  folderId: z.uuid().optional(),
  parentId: z.uuid().optional(),
  tagId: z.array(z.string()).optional(),
  timezone: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  perPage: z.coerce.number().int().min(1).max(100).optional(),
  sort: z.string().optional(),
  name: z.string().optional(),
});

export const visitLinkClicksQuerySchema = viewAnalyticsQuerySchema.extend({
  versionNumber: z.string().optional(),
});

export const visitUserAgentResponseSchema = dataEnvelope(
  z.array(
    z.object({
      device: z.string(),
      browser: z.string(),
      os: z.string(),
      country: z.string(),
      city: z.string(),
    }),
  ),
);

export const visitLinkClicksResponseSchema = dataEnvelope(
  z.array(
    z.object({
      id: z.string(),
      timestamp: z.string(),
      pageNumber: z.string().optional(),
      versionNumber: z.number().int().optional(),
      href: z.string(),
      redirectUrl: z.string(),
    }),
  ),
);

export const visitPageDurationResponseSchema = dataEnvelope(
  z.array(
    z.object({
      pageNumber: z.string(),
      sumDuration: z.number(),
      versionNumber: z.number().optional(),
    }),
  ),
);

export const visitPlaybackSegmentsResponseSchema = dataEnvelope(
  z.array(
    z.object({
      startTime: z.number(),
      endTime: z.number(),
      versionNumber: z.number().optional(),
      time: z.number(),
      playbackRate: z.number().optional(),
      volume: z.number().optional(),
      isMuted: z.number().optional(),
      isFocused: z.number().optional(),
      isFullscreen: z.number().optional(),
    }),
  ),
);

export const dataroomRecentVisitsResponseSchema = dataEnvelope(
  z.object({
    visits: z.array(
      z.object({
        viewId: z.string(),
        viewerId: z.string().nullable(),
        viewerName: z.string().nullable(),
        viewerEmail: z.string().nullable(),
        linkId: z.string().nullable(),
        isEmailVerified: z.boolean(),
        isInternal: z.boolean(),
        isAgreementAccepted: z.boolean(),
        documentsVisited: z.number(),
        documentIds: z.array(z.string()),
        downloads: z.number(),
        uploadCount: z.number(),
        uploads: z.array(
          z.object({
            documentId: z.string(),
            name: z.string(),
            folderCrumbs: z.array(
              z.object({ id: z.string(), name: z.string() }),
            ),
            dataRoomId: z.string().nullable(),
            type: z.string().nullable(),
            contentType: z.string().nullable(),
            uploadedAt: z.string(),
            uploadedByEmail: z.string().nullable(),
          }),
        ),
        firstVisited: z.string(),
        lastVisited: z.string(),
      }),
    ),
    asOf: z.string(),
    total: z.number(),
    pageCount: z.number(),
    servedPage: z.number(),
    totalDownloads: z.number(),
    totalUploads: z.number(),
    uniqueViewers: z.number(),
    totalDocumentsVisited: z.number(),
    nextCursor: z.string().optional(),
  }),
);

const collectVisitUploadSchema = z.object({
  documentId: z.string(),
  name: z.string(),
  folderCrumbs: z.array(z.object({ id: z.string(), name: z.string() })),
  dataRoomId: z.string().nullable(),
  type: z.string().nullable(),
  contentType: z.string().nullable(),
  uploadedAt: z.string(),
  uploadedByEmail: z.string().nullable(),
});

export const collectVisitSchema = z.object({
  viewId: z.string(),
  viewedAt: z.string(),
  viewerName: z.string().nullable(),
  viewerEmail: z.string().nullable(),
  viewerId: z.string().nullable(),
  isEmailVerified: z.boolean(),
  isInternal: z.boolean(),
  isAgreementAccepted: z.boolean(),
  linkId: z.string(),
  linkName: z.string().nullable(),
  uploadCount: z.number(),
  uploads: z.array(collectVisitUploadSchema),
});

export const collectVisitsResponseSchema = dataEnvelope(
  z.object({
    visits: z.array(collectVisitSchema),
    total: z.number(),
    pageCount: z.number(),
    servedPage: z.number(),
    hasMore: z.boolean().optional(),
    cursor: z.object({ viewedAt: z.string(), viewId: z.string() }).optional(),
  }),
);

export const collectVisitsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  perPage: z.coerce.number().int().min(1).max(100).optional(),
  since: z.string().optional(),
  until: z.string().optional(),
  sort: z.string().optional(),
  viewer: z.string().optional(),
});

export const recentVisitsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  perPage: z.coerce.number().int().min(1).max(100).optional(),
  sortId: z.string().optional(),
  sortDesc: z.enum(["true", "false", "1", "0"]).optional(),
  viewers: z.string().optional().describe("JSON array of viewer ids."),
  verifiedOnly: z.enum(["1", "0"]).optional(),
  cursor: z.string().optional(),
  groupId: z.string().optional(),
  linkId: z.string().optional(),
  since: z.string().optional(),
  until: z.string().optional(),
});

/** The index file: JSON payload, or a CSV/XLSX attachment. */

export const contentNodeOwnerSchema = z
  .object({
    id: z.string(),
    name: z.string().nullable(),
    email: z.string(),
    image: z.string().nullable(),
  })
  .nullable();

export const contentNodeBaseFields = {
  nodeId: z.string(),
  name: z.string(),
  parentId: z.string().nullable(),
  position: z.string(),
  indexNumber: z.number().int().nullable(),
  createdAt: z.string(),
  deletedAt: z.string().nullable(),
  owner: contentNodeOwnerSchema,
  uploadedByViewer: z.object({ id: z.string(), email: z.string() }).nullable(),
  tagIds: z.array(z.string()),
};

export const contentNodeRowSchema = z.discriminatedUnion("kind", [
  z.object({
    ...contentNodeBaseFields,
    kind: z.literal("folder"),
    subtreeCounts: z.object({
      documents: z.number().int(),
      folders: z.number().int(),
    }),
  }),
  z.object({
    ...contentNodeBaseFields,
    kind: z.literal("document"),
    documentId: z.string(),
    type: z.string().nullable(),
    contentType: z.string().nullable(),
    pageCount: z.number().int().nullable(),
    convertedPdfPath: z.string().nullable(),
    isAgreement: z.boolean(),
    libraryVisible: z.boolean(),
    downloadOnly: z.boolean(),
    linkCount: z.number().int(),
    viewCount: z.number().int(),
    sourceLink: z
      .object({
        id: z.string(),
        name: z.string().nullable(),
        linkType: z.string(),
      })
      .nullable(),
    datarooms: z.array(z.object({ id: z.string(), name: z.string() })),
  }),
  z.object({
    ...contentNodeBaseFields,
    kind: z.literal("section"),
  }),
]);

export const dataroomDocumentsResponseSchema = dataEnvelope(
  z.object({
    items: z.array(contentNodeRowSchema),
    total: z.number().int(),
    reachableTotal: z.number().int().optional(),
    pageCount: z.number().int(),
    servedPage: z.number().int(),
  }),
);

export const dataroomDocumentsQuerySchema = z.object({
  activeFilter: z.enum(["organization", "deleted"]).optional(),
  include: z
    .string()
    .optional()
    .describe(
      "`nodes` plus optional `tags`/`datarooms`/`counts` hydrate tokens.",
    ),
  parentId: z
    .string()
    .optional()
    .describe(
      "Open folder id; `root` = top level. Aliases: `folderId`, `parent_id`, `folder_id`.",
    ),
  folderId: z.string().optional().describe("Alias for `parentId`."),
  parent_id: z.string().optional().describe("Alias for `parentId`."),
  folder_id: z.string().optional().describe("Alias for `parentId`."),
  tagId: z
    .string()
    .optional()
    .describe("Comma-separated tag ids (repeatable)."),
  cp: z.coerce.number().int().min(1).optional().describe("Content page."),
  cpp: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("Content items per page."),
  cSt: z.string().optional().describe("Content sort."),
  cNm: z.string().optional().describe("Content name search."),
  cCf: z.string().optional().describe("Created-from date filter (ISO)."),
  cCt: z.string().optional().describe("Created-to date filter (ISO)."),
  dUId: z.string().optional().describe("Owner user id filter."),
  dUp: z.enum(["viewer", "member"]).optional().describe("Uploaded-by filter."),
  dTp: z.string().optional().describe("Comma-separated file types."),
  dVs: z.enum(["viewed", "unviewed"]).optional(),
  dLs: z.enum(["linked", "unlinked"]).optional(),
  dAg: z.enum(["agreement", "file"]).optional(),
  dLv: z.enum(["in", "out"]).optional(),
  timezone: z.string().optional(),
});
