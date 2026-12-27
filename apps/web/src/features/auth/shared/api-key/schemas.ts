import { msg } from "@lingui/core/macro";
import { z } from "zod";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { isIpOrCidr } from "@/lib/utils/ipCidr";

export const API_KEY_OWNERS = ["organization", "personal"] as const;

function narrowingSchemas(translate: MsgTr) {
  const ipAllowlistEntry = z
    .string()
    .trim()
    .min(1)
    .max(50)
    .refine(isIpOrCidr, {
      error: translate(
        msg`Must be an IPv4/IPv6 address or CIDR range (e.g. 203.0.113.7 or 10.0.0.0/8).`,
      ),
    });

  const scopeId = z.string().trim().min(1).max(100);

  const narrowingList = z
    .array(scopeId)
    .max(100)
    .nullable()
    .optional()
    .refine(
      (value) => value === undefined || value === null || value.length > 0,
      {
        error: translate(
          msg`Pass null to clear the narrowing, not an empty list.`,
        ),
      },
    );

  const ipAllowlistList = z
    .array(ipAllowlistEntry)
    .max(20)
    .nullable()
    .optional()
    .refine(
      (value) => value === undefined || value === null || value.length > 0,
      {
        error: translate(
          msg`Pass null to clear the allowlist, not an empty list.`,
        ),
      },
    );

  return { narrowingList, ipAllowlistList };
}

export function createApiKeySchema(translate: MsgTr) {
  const { narrowingList, ipAllowlistList } = narrowingSchemas(translate);

  return z
    .object({
      owner: z
        .enum(API_KEY_OWNERS)
        .default("organization")
        .describe(
          "`organization` keys act as their own machine user and keep working when the creator leaves. `personal` keys act as you and are revoked when you leave.",
        ),
      name: z
        .string()
        .trim()
        .min(1)
        .max(100)
        .describe("Key label for the dashboard."),
      expiresInDays: z
        .number()
        .int()
        .min(1)
        .max(365)
        .nullable()
        .optional()
        .describe("Key lifetime in days. Omit for no expiry."),
      dataroomIds: narrowingList.describe("Narrow to datarooms. Omit for all."),
      linkIds: narrowingList.describe("Narrow to links. Omit for all."),
      ipAllowlist: ipAllowlistList.describe(
        "Allowed client IPs or CIDR ranges. Omit for any.",
      ),
    })
    .strict()
    .refine((v) => !(v.dataroomIds?.length && v.linkIds?.length), {
      error: translate(msg`Pass dataroomIds or linkIds, not both`),
    });
}

export type CreateApiKey = z.infer<ReturnType<typeof createApiKeySchema>>;

export function updateApiKeySchema(translate: MsgTr) {
  const { narrowingList, ipAllowlistList } = narrowingSchemas(translate);

  return z
    .object({
      name: z
        .string()
        .trim()
        .min(1)
        .max(100)
        .optional()
        .describe("Key label for the dashboard."),
      expiresAt: z.iso
        .datetime()
        .nullable()
        .optional()
        .refine(
          (value) =>
            value === null ||
            value === undefined ||
            new Date(value).getTime() <= Date.now() + 365 * 24 * 60 * 60 * 1000,
          {
            error: translate(
              msg`Expiry can't be more than 365 days in the future`,
            ),
          },
        )
        .describe("New expiry (ISO timestamp). Null clears expiry."),
      dataroomIds: narrowingList.describe("Narrow to datarooms. Null clears."),
      linkIds: narrowingList.describe("Narrow to links. Null clears."),
      ipAllowlist: ipAllowlistList.describe(
        "Allowed client IPs or CIDR ranges. Null clears.",
      ),
    })
    .strict()
    .refine((v) => Object.keys(v).length > 0, {
      error: translate(msg`No fields to update`),
    })
    .refine((v) => !(v.dataroomIds?.length && v.linkIds?.length), {
      error: translate(msg`Pass dataroomIds or linkIds, not both`),
    });
}

export type UpdateApiKey = z.infer<ReturnType<typeof updateApiKeySchema>>;
