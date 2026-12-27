import { z } from "zod";

import {
  MEMBER_ROLES,
  SUB_STATUS_VALUES,
  type MemberRole,
  type SubStatus,
} from "@hvelv/db/enums";
import {
  organizationIdSchema,
  type OrganizationId,
} from "@hvelv/shared/lib/ids";
import { PLAN_KEYS, type PlanKey } from "@hvelv/stripe/catalog";

export type OrganizationSocialLinks = Record<string, string>;

export interface OrganizationWithAccess {
  id: OrganizationId;
  slug: string;
  name: string;
  logo: string | null;
  description: string | null;
  brandUrl: string | null;
  socialLinks: OrganizationSocialLinks | null;
  metadata: string | null;
  timezone: string | null;
  createdAt: string | Date;
  userRole?: MemberRole | null | undefined;
  region?: string | null | undefined;
  requiresAuth?: boolean | undefined;
}

export type OrgSubscription = {
  planKey: PlanKey | null;
  status: SubStatus;
};

export type OrgSummary = {
  id: OrganizationId;
  name: string;
  slug: string;
  logo: string | null;
  role: MemberRole;
  subscription: OrgSubscription | null;
};

export const orgSubscriptionSchema = z.looseObject({
  planKey: z.enum(PLAN_KEYS).nullable(),
  status: z.enum(SUB_STATUS_VALUES),
});

export const orgSummarySchema = z.looseObject({
  id: organizationIdSchema,
  name: z.string(),
  slug: z.string(),
  logo: z.string().nullable(),
  role: z.enum(MEMBER_ROLES),
  subscription: orgSubscriptionSchema.nullable(),
});

export const organizationWithAccessSchema = z.looseObject({
  id: organizationIdSchema,
  slug: z.string(),
  name: z.string(),
  logo: z.string().nullable(),
  description: z.string().nullable(),
  brandUrl: z.string().nullable(),
  socialLinks: z.record(z.string(), z.string()).nullable(),
  metadata: z.string().nullable(),
  timezone: z.string().nullable(),
  createdAt: z.union([z.string(), z.coerce.date()]),
  userRole: z.enum(MEMBER_ROLES).nullable().optional(),
  region: z.string().nullable().optional(),
  requiresAuth: z.boolean().optional(),
});
