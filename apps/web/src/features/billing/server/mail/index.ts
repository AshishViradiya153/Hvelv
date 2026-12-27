import "server-only";

import type { ReactElement } from "react";
import type { MessageDescriptor } from "@lingui/core";

import {
  intervalLabelMsg,
  billingMsgs as m,
} from "@hvelv/emails/lib/billingMessages";
import { formatShortDate } from "@hvelv/emails/lib/dates";
import { SUPPORT_EMAIL } from "@hvelv/emails/lib/emailConstants";
import { planNameMsg } from "@hvelv/emails/lib/trialMessages";
import CancelScheduledMail from "@hvelv/emails/templates/cancelScheduled";
import PaymentRecoveredMail from "@hvelv/emails/templates/paymentRecovered";
import PlanChangedMail from "@hvelv/emails/templates/planChanged";
import SubscriptionActivatedMail from "@hvelv/emails/templates/subscriptionActivated";
import SubscriptionEndedMail from "@hvelv/emails/templates/subscriptionEnded";

import type { MailCtx } from "@/features/billing/server/mail/context";
import type { MailEvent } from "@/features/billing/server/mail/transitions";
import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { ifEmailEnabled } from "@/lib/emails/sender";
import { sendLocalizedEmail, type EmailCtx } from "@/lib/emails/sendLocalized";
import { normalizeLocale } from "@/lib/i18n/normalizeLocale";

type MailRenderCtx = EmailCtx & {
  planName: string;
  intervalLabel: string;
  periodEnd: string | null;
};

function mailRenderCtx(mailCtx: EmailCtx, ctx: MailCtx): MailRenderCtx {
  const planName = mailCtx.t(planNameMsg(ctx.planKey));
  const intervalLabel = mailCtx.t(
    intervalLabelMsg(ctx.interval === "year" ? "year" : "month"),
  );
  const periodEnd = ctx.periodEnd
    ? formatShortDate(
        ctx.periodEnd,
        normalizeLocale(mailCtx.i18n.locale),
        mailCtx.timeZone,
      )
    : null;
  return { ...mailCtx, planName, intervalLabel, periodEnd };
}

async function deliver(params: {
  ctx: MailCtx;
  event: MailEvent;
  subject: MessageDescriptor;
  subjectValues?:
    ((args: MailRenderCtx) => Record<string, unknown>) | undefined;
  render: (args: MailRenderCtx) => ReactElement;
  anchor?: string | null | undefined;
}): Promise<void> {
  const { ctx, event, subject, subjectValues, render, anchor } = params;

  const settled = await Promise.allSettled(
    ctx.recipients.map((recipient) =>
      sendLocalizedEmail({
        idempotencyKey: emailKey(
          "billing",
          ctx.organizationId,
          event,
          anchor,
          hashEmailAnchor(recipient.email),
        ),
        fromLocalPart: "support",
        to: recipient.email,
        userId: recipient.userId,
        replyTo: SUPPORT_EMAIL,
        subject,
        subjectValues: (mailCtx) => {
          const args = mailRenderCtx(mailCtx, ctx);
          return (
            subjectValues?.(args) ?? {
              planName: args.planName,
              orgName: ctx.orgName,
            }
          );
        },
        render: (mailCtx) => render(mailRenderCtx(mailCtx, ctx)),
      }),
    ),
  );
  for (const [index, result] of settled.entries()) {
    if (result.status === "rejected") {
      console.error(
        JSON.stringify({
          event: "billing.mail.recipient_failed",
          organizationId: ctx.organizationId,
          mailEvent: event,
          recipientIndex: index,
          errorClass:
            result.reason instanceof Error ? result.reason.name : "unknown",
        }),
      );
    }
  }
  const failed = settled.find((result) => result.status === "rejected");
  if (failed?.status === "rejected") throw failed.reason;
}

async function ifEnabled(
  kind: string,
  organizationId: string,
  send: () => Promise<void>,
): Promise<boolean> {
  return ifEmailEnabled("billing", kind, organizationId, send);
}

async function sendEvent(
  ctx: MailCtx,
  event: MailEvent,
  anchor?: string | null,
): Promise<boolean> {
  switch (event) {
    case "activated":
      return ifEnabled("activated", ctx.organizationId, () =>
        deliver({
          ctx,
          event,
          anchor,
          subject: m.subjectActivated,
          render: ({ i18n, planName, intervalLabel }) =>
            SubscriptionActivatedMail({
              i18n,
              orgName: ctx.orgName,
              planName,
              intervalLabel,
              billingUrl: ctx.billingUrl,
            }),
        }),
      );
    case "planChanged":
      return ifEnabled("planChanged", ctx.organizationId, () =>
        deliver({
          ctx,
          event,
          anchor,
          subject: m.subjectPlanChanged,
          render: ({ i18n, planName, intervalLabel }) =>
            PlanChangedMail({
              i18n,
              orgName: ctx.orgName,
              planName,
              intervalLabel,
              billingUrl: ctx.billingUrl,
            }),
        }),
      );
    case "cancelScheduled":
      return ifEnabled("cancelScheduled", ctx.organizationId, () =>
        deliver({
          ctx,
          event,
          anchor,
          subject: m.subjectCancelScheduled,
          subjectValues: ({ planName, periodEnd }) => ({
            planName,
            periodEnd: periodEnd ?? "",
          }),
          render: ({ i18n, planName, periodEnd }) =>
            CancelScheduledMail({
              i18n,
              orgName: ctx.orgName,
              planName,
              periodEnd: periodEnd ?? "",
              billingUrl: ctx.billingUrl,
            }),
        }),
      );
    case "ended":
      return ifEnabled("ended", ctx.organizationId, () =>
        deliver({
          ctx,
          event,
          anchor,
          subject: m.subjectEnded,
          render: ({ i18n, planName }) =>
            SubscriptionEndedMail({
              i18n,
              orgName: ctx.orgName,
              planName,
              billingUrl: ctx.billingUrl,
            }),
        }),
      );
    case "paymentRecovered":
      return ifEnabled("paymentRecovered", ctx.organizationId, () =>
        deliver({
          ctx,
          event,
          anchor,
          subject: m.subjectPaymentRecovered,
          render: ({ i18n, planName }) =>
            PaymentRecoveredMail({
              i18n,
              orgName: ctx.orgName,
              planName,
              billingUrl: ctx.billingUrl,
            }),
        }),
      );
  }
}

export async function sendBillingMails(
  ctx: MailCtx,
  events: MailEvent[],
  anchor?: string | null,
): Promise<boolean> {
  const results = await Promise.allSettled(
    events.map((event) => sendEvent(ctx, event, anchor)),
  );
  for (const [i, result] of results.entries()) {
    if (result.status === "rejected") {
      console.error(
        JSON.stringify({
          event: "billing.mail.failed",
          mailEvent: events[i],
          organizationId: ctx.organizationId,
          errorClass:
            result.reason instanceof Error ? result.reason.name : "unknown",
        }),
      );
    }
  }
  return results.some(
    (result) => result.status === "fulfilled" && result.value,
  );
}
