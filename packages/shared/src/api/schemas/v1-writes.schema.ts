import { z } from "zod";

import { TAG_COLOR_PATTERN } from "../../lib/tagColor.js";
import { hasInvalidTagNameChars } from "../../lib/tagName.js";
import {
  atLeastOneRecipientRequired,
  documentIdOrRoomIdRequired,
  documentIdRequired,
  documentOrFolderRequired,
  documentOrRoomId,
  folderNameInvalidChars,
  folderNameRequired,
  folderNameTooLong,
  intoSectionNotAllowed,
  invalidEmail,
  nameRequired,
  nameTooLong,
  needsPermission,
  noFieldsToUpdate,
  placementExclusive,
  sectionNameInvalidChars,
  sectionNameRequired,
  sectionNameTooLong,
  tagNameInvalidChars,
  watermarkColorInvalid,
  watermarkSourceRequired,
} from "./validationMessages.js";

export const MAX_TAGS_PER_ENTITY = 500;

export const WATERMARK_TEXT_MAX_LENGTH = 2000;

export const ACCESS_LIST_MAX_LENGTH = 100_000;

const watermarkImageSchema = {
  url: z
    .string()
    .describe(
      "Watermark logo. Either a base64 data URL (PNG/JPEG/WebP, uploaded on save) or an existing blob URL to keep.",
    ),
  width: z.number().int().positive().describe("Natural pixel width."),
  height: z.number().int().positive().describe("Natural pixel height."),
  scale: z
    .number()
    .min(0.02)
    .max(1)
    .describe("Display width as a fraction of the page's shorter edge."),
} as const;

const watermarkFieldsSchema = {
  enable_watermark: z.boolean().optional().describe("Enable watermarking."),
  watermark_config_id: z
    .string()
    .optional()
    .describe(
      "Saved watermark config to use. Mutually exclusive with the inline `watermark_*` fields.",
    ),
  watermark_text: z
    .string()
    .max(WATERMARK_TEXT_MAX_LENGTH)
    .optional()
    .describe(
      "Watermark text. Supports {{company}}, {{device}}, {{expiry}}, {{sessionId}}, {{geo}}, {{email}}, {{date}}, {{time}}, {{link}} and {{ip}} placeholders.",
    ),
  watermark_image: z
    .strictObject(watermarkImageSchema)
    .optional()
    .describe("Logo image used as the watermark (with or without text)."),
  watermark_is_tiled: z
    .boolean()
    .optional()
    .describe("Tile the watermark across the page."),
  watermark_position: z
    .string()
    .max(32)
    .optional()
    .describe("Watermark position (e.g. center, top-left)."),
  watermark_rotation: z
    .number()
    .int()
    .min(0)
    .max(360)
    .optional()
    .describe("Watermark rotation in degrees."),
  watermark_color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, watermarkColorInvalid)
    .optional()
    .describe("Watermark color as hex, e.g. #000000."),
  watermark_font_size: z
    .number()
    .int()
    .min(8)
    .max(72)
    .optional()
    .describe("Watermark font size in points."),
  watermark_opacity: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe("Watermark opacity between 0 and 1."),
  watermark_font_family: z
    .enum([
      "helvetica",
      "liberation-sans",
      "liberation-sans-bold",
      "liberation-sans-italic",
      "liberation-sans-bold-italic",
    ])
    .optional()
    .describe("Watermark font family."),
  watermark_apply_on: z
    .enum(["both", "view", "download"])
    .optional()
    .describe(
      "Where the watermark is applied: both, viewer only, or downloads only.",
    ),
} as const;

/** `enable_watermark` requires a saved config, inline text, or an image. */
const watermarkRequiresRefine = (value: {
  enable_watermark?: boolean | undefined;
  watermark_config_id?: string | undefined;
  watermark_text?: string | undefined;
  watermark_image?: unknown;
}) =>
  !value.enable_watermark ||
  Boolean(value.watermark_config_id) ||
  Boolean(value.watermark_text?.trim()) ||
  Boolean(value.watermark_image);

export const createLinkSchema = z
  .strictObject({
    name: z
      .string()
      .trim()
      .max(255)
      .optional()
      .describe("Display name for the link."),
    description: z
      .string()
      .max(500)
      .nullable()
      .optional()
      .describe("Link description."),
    document_id: z
      .string()
      .optional()
      .describe("Document to share. Mutually exclusive with `dataroom_id`."),
    dataroom_id: z
      .string()
      .optional()
      .describe("Dataroom to share. Mutually exclusive with `document_id`."),
    group_id: z
      .string()
      .optional()
      .describe("Restrict access to a viewer group."),
    tag_ids: z
      .array(z.uuid())
      .max(MAX_TAGS_PER_ENTITY)
      .optional()
      .describe("Tag IDs to associate with the link."),
    key: z
      .string()
      .max(100)
      .optional()
      .describe("Custom URL slug for the viewer link."),
    email_protected: z
      .boolean()
      .optional()
      .describe("Require email verification before viewing."),
    email_authenticated: z
      .boolean()
      .optional()
      .describe("Require authenticated email before viewing."),
    allow_download: z
      .boolean()
      .optional()
      .describe("Allow viewers to download the content."),
    enable_notification: z
      .boolean()
      .optional()
      .describe("Notify the owner when the link is viewed."),
    enable_password: z
      .boolean()
      .optional()
      .describe("Enable password protection."),
    password: z
      .string()
      .max(200)
      .optional()
      .describe("Link password when enabled."),
    expires_at: z.iso
      .datetime()
      .nullable()
      .optional()
      .describe("ISO 8601 expiration time, or null to clear."),
    enable_search: z
      .boolean()
      .optional()
      .describe("Enable in-document search for viewers."),
    enable_screenshot_protection: z
      .boolean()
      .optional()
      .describe("Discourage screenshots in the viewer."),
    ...watermarkFieldsSchema,
  })
  .refine((v) => Boolean(v.document_id) || Boolean(v.dataroom_id), {
    error: documentIdOrRoomIdRequired,
  })
  .refine((v) => !(v.document_id && v.dataroom_id), {
    error: documentOrRoomId,
  })
  .superRefine((data, ctx) => {
    if (!watermarkRequiresRefine(data)) {
      ctx.addIssue({
        code: "custom",
        message: watermarkSourceRequired,
        path: ["watermark_text"],
      });
    }
  });

export const tagColorField = z
  .string()
  .regex(TAG_COLOR_PATTERN, "Color must be a hex color, e.g. #336699")
  .describe("Hex color, e.g. #336699.");

export const tagNameField = z
  .string()
  .transform((s) => s.normalize("NFC").trim())
  .pipe(
    z
      .string()
      .min(1, nameRequired)
      .max(255, nameTooLong)
      .refine((s) => !hasInvalidTagNameChars(s), tagNameInvalidChars),
  );

export const createTagSchema = z.strictObject({
  name: tagNameField.describe("Tag name."),
  color: tagColorField.nullable().optional(),
});

export const updateLinkSchema = z
  .strictObject({
    name: z
      .string()
      .transform((s) => s.normalize("NFC").trim())
      .pipe(z.string().min(1, nameRequired).max(255, nameTooLong))
      .optional(),
    description: z.string().max(500).nullable().optional(),
    is_archived: z.boolean().optional(),
    is_active: z.boolean().optional(),
    allow_download: z.boolean().optional(),
    email_protected: z.boolean().optional(),
    email_authenticated: z.boolean().optional(),
    enable_notification: z.boolean().optional(),
    enable_password: z.boolean().optional(),
    password: z.string().max(200).nullable().optional(),
    expires_at: z.iso.datetime().nullable().optional(),
    enable_search: z.boolean().optional(),
    enable_screenshot_protection: z.boolean().optional(),
    tag_ids: z.array(z.uuid()).max(MAX_TAGS_PER_ENTITY).optional(),
    ...watermarkFieldsSchema,
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.is_archived !== undefined ||
      data.is_active !== undefined ||
      data.allow_download !== undefined ||
      data.email_protected !== undefined ||
      data.email_authenticated !== undefined ||
      data.enable_notification !== undefined ||
      data.enable_password !== undefined ||
      data.password !== undefined ||
      data.expires_at !== undefined ||
      data.enable_search !== undefined ||
      data.enable_screenshot_protection !== undefined ||
      data.tag_ids !== undefined ||
      data.enable_watermark !== undefined ||
      data.watermark_config_id !== undefined ||
      data.watermark_text !== undefined ||
      data.watermark_image !== undefined ||
      data.watermark_is_tiled !== undefined ||
      data.watermark_position !== undefined ||
      data.watermark_rotation !== undefined ||
      data.watermark_color !== undefined ||
      data.watermark_font_size !== undefined ||
      data.watermark_opacity !== undefined ||
      data.watermark_font_family !== undefined ||
      data.watermark_apply_on !== undefined,
    { error: noFieldsToUpdate },
  );

export const retargetLinkDocumentSchema = z
  .strictObject({
    document_id: z
      .string()
      .min(1, documentIdRequired)
      .describe(
        "Library document this link should serve. URL identity and access settings stay the same.",
      )
      .optional(),
    documentId: z.string().min(1, documentIdRequired).optional(),
  })
  .transform((value) => ({
    document_id: value.document_id ?? value.documentId ?? "",
  }))
  .refine((value) => value.document_id.length > 0, {
    error: documentIdRequired,
    path: ["document_id"],
  });

export const updateTagSchema = z
  .strictObject({
    name: tagNameField.optional(),
    color: tagColorField.nullable().optional(),
  })
  .refine((d) => d.name !== undefined || d.color !== undefined, {
    error: noFieldsToUpdate,
  });

const NAME_MAX = 255;

export function nameField(options?: {
  max?: number;
  trim?: boolean;
  required?: string;
  tooLong?: string;
}) {
  const max = options?.max ?? NAME_MAX;
  let field = z.string();
  if (options?.trim) field = field.trim();
  return field
    .min(1, options?.required ?? nameRequired)
    .max(max, options?.tooLong ?? nameTooLong);
}

export const folderNameFieldSchema = z
  .string()
  .trim()
  .min(1, folderNameRequired)
  .max(255, folderNameTooLong)
  .regex(/^[^<>:"/\\|?*\p{Cc}]+$/u, folderNameInvalidChars)
  .refine((name) => name !== "." && name !== "..", folderNameInvalidChars);

export const updateFolderSchema = z
  .strictObject({
    name: folderNameFieldSchema.optional(),
    parent_id: z.string().nullable().optional(),
    parentId: z.string().nullable().optional(),
    folder_id: z.string().nullable().optional(),
    folderId: z.string().nullable().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.parent_id !== undefined ||
      data.parentId !== undefined ||
      data.folder_id !== undefined ||
      data.folderId !== undefined,
    { error: noFieldsToUpdate },
  );

const sectionNameFieldSchema = z
  .string()
  .trim()
  .min(1, sectionNameRequired)
  .max(255, sectionNameTooLong)
  .regex(/^[^<>:"/\\|?*]+$/, sectionNameInvalidChars);

const placementInsertFields = {
  before_node_id: z.string().nullable().optional(),
  beforeNodeId: z.string().nullable().optional(),
  after_node_id: z.string().nullable().optional(),
  afterNodeId: z.string().nullable().optional(),
  into_section_id: z.string().nullable().optional(),
  intoSectionId: z.string().nullable().optional(),
  node_type: z.enum(["FOLDER", "SECTION"]).optional(),
  nodeType: z.enum(["FOLDER", "SECTION"]).optional(),
} as const;

function refinePlacementInsert(
  data: {
    before_node_id?: string | null | undefined;
    beforeNodeId?: string | null | undefined;
    after_node_id?: string | null | undefined;
    afterNodeId?: string | null | undefined;
    into_section_id?: string | null | undefined;
    intoSectionId?: string | null | undefined;
    node_type?: "FOLDER" | "SECTION" | undefined;
    nodeType?: "FOLDER" | "SECTION" | undefined;
    name?: string | undefined;
  },
  ctx: z.RefinementCtx,
) {
  const before = data.beforeNodeId ?? data.before_node_id ?? null;
  const after = data.afterNodeId ?? data.after_node_id ?? null;
  const intoSection = data.intoSectionId ?? data.into_section_id ?? null;
  const placeCount = [before, after, intoSection].filter(Boolean).length;
  if (placeCount > 1) {
    ctx.addIssue({
      code: "custom",
      message: placementExclusive,
      path: ["before_node_id"],
    });
  }

  const kind = data.node_type ?? data.nodeType ?? "FOLDER";
  if (kind === "SECTION" && intoSection) {
    ctx.addIssue({
      code: "custom",
      message: intoSectionNotAllowed,
      path: ["into_section_id"],
    });
  }
  const rawName = data.name;
  if (kind === "FOLDER") {
    if (!rawName?.trim()) {
      ctx.addIssue({
        code: "custom",
        message: folderNameRequired,
        path: ["name"],
      });
      return;
    }
    const parsed = folderNameFieldSchema.safeParse(rawName);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({ ...issue, path: ["name"] });
      }
    }
    return;
  }

  // Name optional; server defaults to "Untitled Section".
  if (rawName != null && rawName.trim() !== "") {
    const parsed = sectionNameFieldSchema.safeParse(rawName);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({ ...issue, path: ["name"] });
      }
    }
  }
}

export const createFolderSchema = z
  .strictObject({
    name: folderNameFieldSchema
      .optional()
      .describe("Folder/section name. Sections default to Untitled Section."),
    parent_id: z
      .string()
      .nullable()
      .optional()
      .describe("Parent folder ID. Omit or use `root` for a top-level folder."),
    parentId: z.string().nullable().optional(),
    folder_id: z.string().nullable().optional(),
    folderId: z.string().nullable().optional(),
    ...placementInsertFields,
  })
  .superRefine(refinePlacementInsert);

export const createDataroomSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1, nameRequired)
    .max(255, nameTooLong)
    .describe("Dataroom name."),
  description: z
    .string()
    .max(1000)
    .nullable()
    .optional()
    .describe("Optional description."),
  purpose_type: z
    .string()
    .max(100)
    .nullable()
    .optional()
    .describe("Dataroom purpose type."),
  custom_purpose: z
    .string()
    .max(255)
    .nullable()
    .optional()
    .describe("Custom purpose when OTHER is selected."),
});

export const updateDocumentSchema = z
  .strictObject({
    name: z
      .string()
      .trim()
      .min(1, nameRequired)
      .max(255, nameTooLong)
      .optional(),
    download_only: z.boolean().optional(),
    folder_id: z.string().nullable().optional(),
    folderId: z.string().nullable().optional(),
    parent_id: z.string().nullable().optional(),
    parentId: z.string().nullable().optional(),
    tag_ids: z.array(z.uuid()).max(MAX_TAGS_PER_ENTITY).optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.download_only !== undefined ||
      data.folder_id !== undefined ||
      data.folderId !== undefined ||
      data.parent_id !== undefined ||
      data.parentId !== undefined ||
      data.tag_ids !== undefined,
    { error: noFieldsToUpdate },
  );

export const updateDataroomSchema = z
  .strictObject({
    name: z
      .string()
      .trim()
      .min(1, nameRequired)
      .max(255, nameTooLong)
      .optional(),
    description: z.string().max(1000).nullable().optional(),
    is_archived: z.boolean().optional(),
    enable_qa: z.boolean().optional(),
    room_only_uploads: z.boolean().optional(),
    purpose_type: z.string().max(100).nullable().optional(),
    custom_purpose: z.string().max(255).nullable().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.is_archived !== undefined ||
      data.enable_qa !== undefined ||
      data.room_only_uploads !== undefined ||
      data.purpose_type !== undefined ||
      data.custom_purpose !== undefined,
    { error: noFieldsToUpdate },
  );

export const createGroupSchema = z.strictObject({
  name: z
    .string()
    .transform((s) => s.normalize("NFC").trim())
    .pipe(z.string().min(1, nameRequired).max(255, nameTooLong)),
  description: z.string().max(500).nullable().optional(),
  allow_for_everyone: z.boolean().optional(),
  enable_allow_list: z.boolean().optional(),
  allow_list: z.array(z.string()).max(1000).optional(),
  dataroom_id: z.string().nullable().optional(),
});

export const updateGroupSchema = z
  .strictObject({
    name: z
      .string()
      .transform((s) => s.normalize("NFC").trim())
      .pipe(z.string().min(1, nameRequired).max(255, nameTooLong))
      .optional(),
    description: z.string().max(500).nullable().optional(),
    allow_for_everyone: z.boolean().optional(),
    is_archived: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.allow_for_everyone !== undefined ||
      data.is_archived !== undefined,
    { error: noFieldsToUpdate },
  );

export const linkPermissionItemSchema = z
  .strictObject({
    document_id: z.string().optional(),
    folder_id: z.string().optional(),
    can_view: z.boolean(),
    can_download: z.boolean(),
  })
  .refine(
    (data) => data.document_id !== undefined || data.folder_id !== undefined,
    { error: documentOrFolderRequired },
  );

export const updateLinkPermissionsSchema = z.strictObject({
  permissions: z
    .array(linkPermissionItemSchema)
    .min(1, needsPermission)
    .max(1000),
});

/** Watermark write body - camelCase, unlike the snake_case v1 schemas. */
export const updateOrganizationSchema = z.strictObject({
  name: z.string().min(1, nameRequired).max(255, nameTooLong).optional(),
  slug: z
    .string()
    .min(1)
    .max(100)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must be lowercase letters, numbers and single hyphens",
    )
    .optional(),
  logo: z.string().max(2048).nullable().optional(),
  description: z.string().max(280).nullable().optional(),
  brandUrl: z.string().max(2048).nullable().optional(),
  socialLinks: z.record(z.string(), z.string()).nullable().optional(),
  // IANA zone; the handler canonicalizes aliases/case and rejects
  // non-zones (full validation lives server-side, not in this schema).
  timezone: z.string().min(1).max(64).nullable().optional(),
  /** Require every human member to enroll in 2FA (stored in org metadata). */
  twoFactorRequired: z.boolean().optional(),
});

const linkPresetFieldsSchema = {
  email_protected: z.boolean().optional(),
  email_authenticated: z.boolean().optional(),
  allow_download: z.boolean().optional(),
  enable_notification: z.boolean().optional(),
  enable_password: z.boolean().optional(),
  password: z.string().optional(),
  enable_screenshot_protection: z.boolean().optional(),
  enable_screen_fencing: z.boolean().optional(),
  enable_index_file: z.boolean().optional(),
  enable_search: z.boolean().optional(),
  expires_at: z.iso.datetime().nullable().optional(),
  enable_allow_list: z.boolean().optional(),
  allow_list: z.string().max(ACCESS_LIST_MAX_LENGTH).optional(),
  enable_deny_list: z.boolean().optional(),
  deny_list: z.string().max(ACCESS_LIST_MAX_LENGTH).optional(),
  enable_custom_meta_tag: z.boolean().optional(),
  meta_title: z.string().optional(),
  meta_description: z.string().optional(),
  meta_image: z.string().optional(),
  meta_favicon: z.string().optional(),
  enable_agreement: z.boolean().optional(),
  agreement_id: z.string().optional(),
  viewer_upload_enabled: z
    .boolean()
    .optional()
    .describe("Allow viewer uploads on dataroom links using the preset."),
  ...watermarkFieldsSchema,
  enable_custom_fields: z.boolean().optional(),
  custom_fields: z
    .array(
      z.strictObject({
        type: z.enum([
          "SHORT_TEXT",
          "LONG_TEXT",
          "NUMBER",
          "PHONE_NUMBER",
          "URL",
          "CHECKBOX",
          "SELECT",
          "MULTI_SELECT",
        ]),
        identifier: z
          .string()
          .min(1)
          .max(64)
          .regex(
            /^[a-z0-9_]+$/i,
            "Identifier must be letters, numbers, or underscores",
          ),
        label: z.string().min(1).max(80),
        placeholder: z.string().optional(),
        required: z.boolean().optional(),
        options: z.array(z.string()).max(50).optional(),
      }),
    )
    .max(3)
    .optional(),
  pause_when_muted: z.boolean().optional(),
  disable_playback_speed_change: z.boolean().optional(),
  disable_fast_forward: z.boolean().optional(),
  brand_kit_id: z
    .string()
    .nullable()
    .optional()
    .describe("Brand kit ID applied to links created with the preset."),
  tag_ids: z
    .array(z.uuid())
    .max(MAX_TAGS_PER_ENTITY)
    .optional()
    .describe("Tag IDs to apply to links created with the preset."),
} as const;

export const createLinkPresetSchema = z
  .strictObject({
    name: z
      .string()
      .transform((s) => s.normalize("NFC").trim())
      .pipe(z.string().min(1, nameRequired).max(255, nameTooLong)),
    ...linkPresetFieldsSchema,
    email_authenticated: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    if (!watermarkRequiresRefine(data)) {
      ctx.addIssue({
        code: "custom",
        message: watermarkSourceRequired,
        path: ["watermark_text"],
      });
    }
  });

export const updateLinkPresetSchema = z
  .strictObject({
    name: z
      .string()
      .transform((s) => s.normalize("NFC").trim())
      .pipe(z.string().min(1, nameRequired).max(255, nameTooLong))
      .optional(),
    ...linkPresetFieldsSchema,
  })
  .refine((data) => Object.keys(data).length > 0, {
    error: noFieldsToUpdate,
  });

export const createLinkInvitationSchema = z.strictObject({
  recipient_emails: z
    .array(z.email(invalidEmail))
    .min(1, atLeastOneRecipientRequired)
    .max(500),
  subject: z.string().max(500).optional(),
  custom_message: z.string().max(5000).nullable().optional(),
  template_id: z.string().nullable().optional(),
  distribution_mode: z.enum(["SINGLE_LINK", "PER_RECIPIENT_LINK"]).optional(),
  send_copy_to_sender: z.boolean().optional(),
  send_mode: z.enum(["now", "draft", "schedule"]).optional(),
  scheduled_at: z.iso.datetime().nullable().optional(),
});

export const addDataroomDocumentsSchema = z.strictObject({
  document_ids: z.array(z.string()).min(1).max(500),
  folder_id: z.string().nullable().optional(),
  folderId: z.string().nullable().optional(),
  parent_id: z.string().nullable().optional(),
  parentId: z.string().nullable().optional(),
});

export const createDataroomFolderSchema = z
  .strictObject({
    name: z.string().trim().max(255).optional(),
    parent_id: z.string().nullable().optional(),
    parentId: z.string().nullable().optional(),
    folder_id: z.string().nullable().optional(),
    folderId: z.string().nullable().optional(),
    ...placementInsertFields,
  })
  .superRefine(refinePlacementInsert);

export const addGroupMemberSchema = z.strictObject({
  email: z.email(),
});
