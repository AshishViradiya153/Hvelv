/* @license Enterprise */

import "server-only";

import type { ReactElement } from "react";
import type { MessageDescriptor } from "@lingui/core";
import { waitUntil } from "@vercel/functions";

import { billingMsgs as bm } from "@hvelv/emails/lib/billingMessages";
import { formatShortDate } from "@hvelv/emails/lib/dates";
import { SUPPORT_EMAIL } from "@hvelv/emails/lib/emailConstants";
import { trialMsgs as m, planNameMsg } from "@hvelv/emails/lib/trialMessages";

import {
  loadTrialCtx,
  type TrialCtx,
} from "@/features/billing/server/subscriptions/trial/context";
import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { ifEmailEnabled } from "@/lib/emails/sender";
import { sendLocalizedEmail, type EmailCtx } from "@/lib/emails/sendLocalized";
import { normalizeLocale } from "@/lib/i18n/normalizeLocale";
import { redis } from "@/lib/redis";

async function deliver(params: {
  ctx: TrialCtx;
  subject: MessageDescriptor;
  subjectValues?:
    | ((
        args: EmailCtx & { planName: string; userName: string | null },
      ) => Record<string, unknown>)
    | undefined;
  render: (
    args: EmailCtx & { planName: string; userName: string | null },
  ) => ReactElement;
}): Promise<void> {
  const { ctx, subject, subjectValues, render } = params;
  const nameMsg = planNameMsg(ctx.planKey);

  const settled = await Promise.allSettled(
    ctx.recipients.map((recipient) =>
      sendLocalizedEmail({
        // Per-recipient + boundary key: a shared key dedupes members 2..n
        // at Resend into silence (auditor P1).
        idempotencyKey: emailKey(
          "trial",
          ctx.organizationId,
          subject.id,
          ctx.endsAt.getTime(),
          hashEmailAnchor(recipient.email),
        ),
        fromLocalPart: "support",
        to: recipient.email,
        userId: recipient.userId,
        replyTo: SUPPORT_EMAIL,
        subject,
        subjectValues: (mailCtx) => {
          const planName = mailCtx.t(nameMsg);
          return (
            subjectValues?.({
              ...mailCtx,
              planName,
              userName: recipient.name,
            }) ?? { planName }
          );
        },
        render: (mailCtx) => {
          const planName = mailCtx.t(nameMsg);
          return render({ ...mailCtx, planName, userName: recipient.name });
        },
      }),
    ),
  );
  const failed = settled.find((r) => r.status === "rejected");
  if (failed?.status === "rejected") throw failed.reason;
}

async function ifEnabled(
  kind: string,
  organizationId: string,
  send: () => Promise<unknown>,
): Promise<boolean> {
  return ifEmailEnabled("trial", kind, organizationId, send);
}

async function mailStarted(ctx: TrialCtx): Promise<boolean> {
  const { default: TrialStartedMail } =
    await import("@hvelv/emails/templates/trialStarted");
  return ifEnabled("started", ctx.organizationId, () =>
    deliver({
      ctx,
      subject: m.subjectStarted,
      render: ({ i18n, timeZone, planName }) =>
        TrialStartedMail({
          i18n,
          planName,
          days: ctx.days,
          endsAt: ctx.endsAt,
          timeZone,
          url: ctx.url,
        }),
    }),
  );
}

export async function mailEndingSoon(
  ctx: TrialCtx,
  opts?: { notify?: boolean | undefined },
): Promise<boolean> {
  const { default: TrialEndingSoonMail } =
    await import("@hvelv/emails/templates/trialEndingSoon");
  const sent = await ifEnabled("ending_soon", ctx.organizationId, () =>
    deliver({
      ctx,
      subject: m.subjectEndingSoon,
      subjectValues: ({ i18n, timeZone }) => ({
        organizationName: ctx.orgName,
        trialEndsAt: formatShortDate(
          ctx.endsAt,
          normalizeLocale(i18n.locale),
          timeZone,
        ),
      }),
      render: ({ i18n, timeZone, userName }) =>
        TrialEndingSoonMail({
          i18n,
          userName,
          organizationName: ctx.orgName,
          endsAt: ctx.endsAt,
          timeZone,
          billingUrl: ctx.billingUrl,
        }),
    }),
  );
  if (opts?.notify !== false) {
    const { emit, notifyTrialEnding } =
      await import("@/features/notifications/server");
    await emit("trial:ending", () =>
      notifyTrialEnding(ctx.organizationId, ctx.endsAt),
    );
  }
  return sent;
}

export async function mailTrialConverting(
  ctx: TrialCtx,
  opts?: { notify?: boolean | undefined },
): Promise<boolean> {
  const { default: TrialConvertingMail } =
    await import("@hvelv/emails/templates/trialConverting");
  const sent = await ifEnabled("converting", ctx.organizationId, () =>
    deliver({
      ctx,
      subject: m.subjectConverting,
      subjectValues: ({ i18n, timeZone }) => ({
        organizationName: ctx.orgName,
        trialEndsAt: formatShortDate(
          ctx.endsAt,
          normalizeLocale(i18n.locale),
          timeZone,
        ),
      }),
      render: ({ i18n, timeZone, planName, userName }) =>
        TrialConvertingMail({
          i18n,
          userName,
          organizationName: ctx.orgName,
          planName,
          days: ctx.days,
          endsAt: ctx.endsAt,
          timeZone,
          billingUrl: ctx.billingUrl,
        }),
    }),
  );
  if (opts?.notify !== false) {
    const { emit, notifyTrialEnding } =
      await import("@/features/notifications/server");
    await emit("trial:ending", () =>
      notifyTrialEnding(ctx.organizationId, ctx.endsAt),
    );
  }
  return sent;
}

export async function mailSubscriptionRenewing(params: {
  organizationId: string;
  to: string;
  userId: string;
  userName: string | null;
  organizationName: string;
  planKey: TrialCtx["planKey"];
  periodEnd: Date;
  billingUrl: string;
}): Promise<boolean> {
  const {
    organizationId,
    to,
    userId,
    userName,
    organizationName,
    planKey,
    periodEnd,
    billingUrl,
  } = params;
  const { default: SubscriptionRenewingMail } =
    await import("@hvelv/emails/templates/subscriptionRenewing");
  return ifEnabled("renewal", organizationId, () =>
    sendLocalizedEmail({
      idempotencyKey: emailKey(
        "subscription-renewal",
        organizationId,
        periodEnd.getTime(),
        hashEmailAnchor(to),
      ),
      fromLocalPart: "support",
      to,
      userId,
      replyTo: SUPPORT_EMAIL,
      subject: bm.subjectRenewal,
      subjectValues: (mailCtx) => ({
        orgName: organizationName,
        planName: mailCtx.t(planNameMsg(planKey)),
        periodEnd: formatShortDate(
          periodEnd,
          normalizeLocale(mailCtx.i18n.locale),
          mailCtx.timeZone,
        ),
      }),
      render: (mailCtx) =>
        SubscriptionRenewingMail({
          i18n: mailCtx.i18n,
          userName,
          organizationName,
          planName: mailCtx.t(planNameMsg(planKey)),
          periodEnd,
          timeZone: mailCtx.timeZone,
          billingUrl,
        }),
    }),
  );
}

export async function mailEnded(ctx: TrialCtx): Promise<boolean> {
  const { default: TrialEndedMail } =
    await import("@hvelv/emails/templates/trialEnded");
  const sent = await ifEnabled("ended", ctx.organizationId, () =>
    deliver({
      ctx,
      subject: m.subjectEnded,
      subjectValues: ({ planName }) => ({
        organizationName: ctx.orgName,
        planName,
      }),
      render: ({ i18n, planName, userName }) =>
        TrialEndedMail({
          i18n,
          userName,
          organizationName: ctx.orgName,
          planName,
          url: ctx.billingUrl,
        }),
    }),
  );
  const { emit } = await import("@/features/notifications/server");
  const { notifyTrialEnded } = await import("@/features/notifications/server");
  await emit("trial:ended", () => notifyTrialEnded(ctx.organizationId));
  return sent;
}

export async function mailRetentionWarning(
  ctx: TrialCtx,
  deleteAt: Date,
): Promise<boolean> {
  const { default: TrialRetentionWarningMail } =
    await import("@hvelv/emails/templates/trialRetentionWarning");
  return ifEnabled("retention_warning", ctx.organizationId, () =>
    deliver({
      ctx,
      subject: m.subjectRetentionWarning,
      subjectValues: ({ i18n, timeZone }) => ({
        organizationName: ctx.orgName,
        deleteAt: formatShortDate(
          deleteAt,
          normalizeLocale(i18n.locale),
          timeZone,
        ),
      }),
      render: ({ i18n, timeZone, userName }) =>
        TrialRetentionWarningMail({
          i18n,
          userName,
          organizationName: ctx.orgName,
          deleteAt,
          timeZone,
          billingUrl: ctx.billingUrl,
        }),
    }),
  );
}

export async function mailRetentionDeleted(params: {
  organizationId: string;
  to: string;
  userId: string | null;
  userName: string | null;
  organizationName: string;
}): Promise<void> {
  const { organizationId, to, userId, userName, organizationName } = params;
  const { default: TrialRetentionDeletedMail } =
    await import("@hvelv/emails/templates/trialRetentionDeleted");

  await ifEnabled("retention_deleted", organizationId, () =>
    sendLocalizedEmail({
      idempotencyKey: emailKey("trial-retention-deleted", organizationId),
      fromLocalPart: "support",
      to,
      userId,
      replyTo: SUPPORT_EMAIL,
      subject: m.subjectRetentionDeleted,
      subjectValues: { organizationName },
      render: ({ i18n }) =>
        TrialRetentionDeletedMail({
          i18n,
          userName,
          organizationName,
        }),
    }),
  );
}

async function claimWelcomeOnce(organizationId: string): Promise<boolean> {
  if (!redis) return true;
  try {
    const claimed = await redis.set(`billing:welcome:${organizationId}`, "1", {
      nx: true,
      ex: 30 * 24 * 60 * 60,
    });
    return Boolean(claimed);
  } catch (error) {
    console.error("[queueWelcome] claim failed:", { organizationId, error });
    return false;
  }
}

async function releaseWelcomeClaim(organizationId: string): Promise<void> {
  if (!redis) return;
  try {
    await redis.del(`billing:welcome:${organizationId}`);
  } catch (error) {
    console.error("[queueWelcome] claim release failed:", {
      organizationId,
      error,
    });
  }
}

export function queueWelcome(organizationId: string): void {
  waitUntil(
    (async () => {
      if (!(await claimWelcomeOnce(organizationId))) return;
      const ctx = await loadTrialCtx(organizationId);
      const sent = ctx ? await mailStarted(ctx) : false;
      if (!sent) await releaseWelcomeClaim(organizationId);
    })().catch(async (error: unknown) => {
      console.error("[queueWelcome] Failed:", { organizationId, error });
      await releaseWelcomeClaim(organizationId);
    }),
  );
}
