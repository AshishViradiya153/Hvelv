import { z } from "zod";

import { LINK_AUDIENCE_TYPE_VALUES } from "@hvelv/db/enums";

import type { PermsPage } from "@/features/sharing/shared/permissions/permsParams.ts";

export type StoredFlags = {
  canView: boolean;
  canDownload: boolean;
  hasRow: boolean;
};

type PermSource =
  | "link_permission"
  | "group_permission"
  | "link_allow_download"
  | "default"
  | "download_only";

export type PermEffective = {
  canView: boolean;
  canDownload: boolean;
  source: PermSource;
};

export type PermsRoom = {
  id: string;
  name: string;
};

export type PermsLinkRow = {
  id: string;
  name: string | null;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  groupId: string | null;
  groupName: string | null;
  isGranularLink: boolean;
  pendingReview: boolean;
  permission: StoredFlags;
  effective: PermEffective;
};

export type PermsGroupRow = {
  id: string;
  name: string;
  linkCount: number;
  stored: StoredFlags;
};

type PermsReview = {
  state: "NEW" | "UPDATED";
  taskSubmission: boolean;
};

export type PermsMatrix = {
  datarooms: PermsRoom[];
  selectedDataroomId: string | null;
  dataroom: {
    id: string;
    name: string;
  } | null;
  links: PermsLinkRow[];
  groups: PermsGroupRow[];
  review: PermsReview | null;
  linksPagination: PermsPage;
  groupsPagination: PermsPage;
};

const storedFlagsSchema = z.object({
  canView: z.boolean(),
  canDownload: z.boolean(),
  hasRow: z.boolean(),
});

const permsPageSchema = z.object({
  page: z.number(),
  perPage: z.number(),
  total: z.number(),
  pageCount: z.number(),
});

export const permsMatrixSchema = z.object({
  datarooms: z.array(z.object({ id: z.string(), name: z.string() })),
  selectedDataroomId: z.string().nullable(),
  dataroom: z.object({ id: z.string(), name: z.string() }).nullable(),
  links: z.array(
    z.object({
      id: z.string(),
      name: z.string().nullable(),
      audienceType: z.enum(LINK_AUDIENCE_TYPE_VALUES),
      groupId: z.string().nullable(),
      groupName: z.string().nullable(),
      isGranularLink: z.boolean(),
      pendingReview: z.boolean(),
      permission: storedFlagsSchema,
      effective: z.object({
        canView: z.boolean(),
        canDownload: z.boolean(),
        source: z.enum([
          "link_permission",
          "group_permission",
          "link_allow_download",
          "default",
          "download_only",
        ]),
      }),
    }),
  ),
  groups: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      linkCount: z.number(),
      stored: storedFlagsSchema,
    }),
  ),
  review: z
    .object({
      state: z.enum(["NEW", "UPDATED"]),
      taskSubmission: z.boolean(),
    })
    .nullable(),
  linksPagination: permsPageSchema,
  groupsPagination: permsPageSchema,
});
