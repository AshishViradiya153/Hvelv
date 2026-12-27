import "server-only";

import type { ReactElement } from "react";
import type { MessageDescriptor } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import {
  emailI18n,
  emailI18nAndTimeZone,
  emailI18nFor,
  resolveEmailPrefsByEmail,
  type ResolvedEmailPrefs,
} from "@/lib/emails/i18n";
import { isEmailEnabled, sendEmail } from "@/lib/emails/sender";

function unsubscribeHeaders(
  url: string | undefined,
): Record<string, string> | undefined {
  if (!url) return undefined;
  if (/[\r\n>]/.test(url)) throw new Error("Invalid List-Unsubscribe URL");
  const headers: Record<string, string> = {
    "List-Unsubscribe": `<${url}>`,
  };
  return headers;
}

export type EmailCtx = {
  i18n: Awaited<ReturnType<typeof emailI18nFor>>;
  t: ReturnType<typeof msgTr>;
  timeZone: string;
  hour12: boolean;
};

export type EmailSubjectVals =
  Record<string, unknown> | ((ctx: EmailCtx) => Record<string, unknown>);

export async function sendLocalizedEmail(params: {
  to: string;
  userId?: string | null | undefined;
  fromLocalPart: string;
  cc?: string[] | undefined;
  replyTo?: string | undefined;
  listUnsubscribe?: string | undefined;
  subject: MessageDescriptor;
  subjectValues?: EmailSubjectVals | undefined;
  render: (ctx: EmailCtx) => ReactElement;
  idempotencyKey?: string | null | undefined;
  organizationId?: string | null | undefined;
}): Promise<{ id?: string | undefined }> {
  if (!isEmailEnabled()) {
    console.warn(
      `Email skipped (Resend not configured) - ${params.fromLocalPart}:`,
      { organizationId: params.organizationId ?? undefined },
    );
    return {};
  }
  const { i18n, timeZone, hour12 } = await emailI18nAndTimeZone({
    email: params.to,
    userId: params.userId,
  });
  const t = msgTr(i18n);
  const ctx = { i18n, t, timeZone, hour12 };
  const subjectValues =
    typeof params.subjectValues === "function"
      ? params.subjectValues(ctx)
      : params.subjectValues;

  return sendEmail({
    fromLocalPart: params.fromLocalPart,
    to: params.to,
    cc: params.cc,
    replyTo: params.replyTo,
    headers: unsubscribeHeaders(params.listUnsubscribe),
    subject: t(params.subject, subjectValues),
    react: params.render(ctx),
    idempotencyKey: params.idempotencyKey,
  });
}

interface RecipientOutcome {
  to: string;
  error: unknown;
}

/** One message per address so each recipient gets their locale; failures don't stop the batch. */
async function sendLocalizedEachSettled(
  recipients: string[],
  params: Omit<
    Parameters<typeof sendLocalizedEmail>[0],
    "to" | "cc" | "idempotencyKey"
  > & {
    render: (ctx: EmailCtx) => ReactElement;
    idempotencyKeyFor?: ((to: string) => string | null | undefined) | undefined;
  },
): Promise<RecipientOutcome[]> {
  if (!isEmailEnabled()) {
    console.warn(
      `Email skipped (Resend not configured) - ${params.fromLocalPart}:`,
      { organizationId: params.organizationId ?? undefined },
    );
    return recipients.map((to) => ({ to, error: null }));
  }
  const unique = [
    ...new Set(
      recipients.flatMap((e) => {
        const trimmed = e.trim();
        return trimmed ? [trimmed] : [];
      }),
    ),
  ];

  const explicitUserId = params.userId ?? null;
  const prefsByEmail: Map<string, ResolvedEmailPrefs> =
    unique.length > 0 && !explicitUserId
      ? await resolveEmailPrefsByEmail(unique)
      : new Map<string, ResolvedEmailPrefs>();

  return mapWithConcurrency(unique, 5, async (to) => {
    try {
      const resolved = !explicitUserId ? prefsByEmail.get(to) : undefined;
      if (resolved) {
        const i18n = await emailI18n(resolved.locale);
        const t = msgTr(i18n);
        const ctx = {
          i18n,
          t,
          timeZone: resolved.timeZone,
          hour12: resolved.hour12,
        };
        const subjectValues =
          typeof params.subjectValues === "function"
            ? params.subjectValues(ctx)
            : params.subjectValues;
        await sendEmail({
          fromLocalPart: params.fromLocalPart,
          to,
          replyTo: params.replyTo,
          headers: unsubscribeHeaders(params.listUnsubscribe),
          subject: t(params.subject, subjectValues),
          react: params.render(ctx),
          idempotencyKey: params.idempotencyKeyFor?.(to) ?? null,
        });
      } else {
        await sendLocalizedEmail({
          ...params,
          to,
          idempotencyKey: params.idempotencyKeyFor?.(to) ?? null,
        });
      }
      return { to, error: null };
    } catch (error) {
      return { to, error };
    }
  });
}

/** Aggregate partial failures; idempotency keys make retries safe. */
export async function sendLocalizedEach(
  recipients: string[],
  params: Omit<
    Parameters<typeof sendLocalizedEmail>[0],
    "to" | "cc" | "idempotencyKey"
  > & {
    render: (ctx: EmailCtx) => ReactElement;
    idempotencyKeyFor?: ((to: string) => string | null | undefined) | undefined;
  },
): Promise<void> {
  const outcomes = await sendLocalizedEachSettled(recipients, params);
  const failed = outcomes.filter((outcome) => outcome.error !== null);
  if (failed.length > 0) {
    throw new Error(
      `Failed to send email to ${failed.length} of ${outcomes.length} recipient(s)`,
      {
        // Error names only: messages/causes can embed recipient addresses.
        cause: failed.map((f) =>
          f.error instanceof Error ? f.error.name : "unknown",
        ),
      },
    );
  }
}
