import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { z } from "zod";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

export const VIEWER_REPORT_REASONS = [
  "unauthorized",
  "privacy",
  "copyright",
  "misleading",
  "malware",
  "illegal",
  "other",
] as const;

export type ViewerReportReason = (typeof VIEWER_REPORT_REASONS)[number];

export const URGENT_REASONS: readonly ViewerReportReason[] = [
  "unauthorized",
  "illegal",
];

export const VIEWER_REPORT_REASON_LABELS: Record<
  ViewerReportReason,
  MessageDescriptor
> = {
  unauthorized: msg`I shouldn't have access to this content`,
  privacy: msg`Privacy violation or personal data exposure`,
  copyright: msg`Intellectual property infringement`,
  misleading: msg`Misleading or fraudulent information`,
  malware: msg`Malware, phishing, or scams`,
  illegal: msg`Illegal or regulated activity`,
  other: msg`Other`,
};

export const VIEWER_REPORT_MESSAGE_MAX = 500;

export function viewerReportBodySchema(translate: MsgTr) {
  return z.object({
    reason: z.enum(VIEWER_REPORT_REASONS),
    message: z.string().trim().max(VIEWER_REPORT_MESSAGE_MAX).optional(),
    viewId: z.string().trim().min(1).max(128),
    proof: z.string().trim().min(1).max(2048).optional(),
    pagePath: z
      .string()
      .trim()
      .max(1_024)
      .regex(/^\//, translate(msg`Page path must start with /`))
      .refine(
        (value) => !value.includes("?") && !value.includes("#"),
        translate(msg`Page path must not include a query or fragment`),
      )
      .optional(),
  });
}
