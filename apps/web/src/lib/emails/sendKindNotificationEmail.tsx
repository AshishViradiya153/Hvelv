import "server-only";

import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { and, db, eq, inArray } from "@hvelv/db";
import type { NotificationCategory, NotificationKind } from "@hvelv/db/enums";
import { Member, User } from "@hvelv/db/schema";
import { EmailCallToAction } from "@hvelv/emails/primitives/emailCallToAction";
import {
  AuthEmailFootnote,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "@hvelv/emails/templates/authEmailLayout";

import { hasGenericEmailChannel } from "@/features/notifications/emailKinds";
import { plainTextFromRefs } from "@/features/notifications/refs";
import { emailRecipients } from "@/features/notifications/server/resolve";
import { decodeBody } from "@/features/notifications/shared/bodies";
import { notificationBodyText } from "@/features/notifications/shared/bodyMessages";
import { metaFor } from "@/features/notifications/shared/kinds";
import { sha256Hex } from "@/lib/crypto/sha256";
import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { notificationPreferencesUrl } from "@/lib/emails/notifyLink";
import { sendLocalizedEmail } from "@/lib/emails/sendLocalized";
import { applyViewVelocityCap } from "@/lib/emails/velocityCap";
import { getAppUrl } from "@/lib/env/envAccessors";

const CATEGORY_SUBJECTS: Record<NotificationCategory, MessageDescriptor> = {
  VIEWS: msg`New document activity`,
  QA_TASKS: msg`Question or task update`,
  AGREEMENTS: msg`Agreement update`,
  SHARING: msg`Sharing update`,
  UPLOADS: msg`Upload update`,
  BILLING: msg`Workspace billing update`,
  SYSTEM: msg`Workspace update`,
};

const EMAIL_FOOTNOTE = msg`Change which emails you get in workspace notification settings.`;
const OPEN_CTA = msg`Open in Hvelv`;

export type KindEmailInput = {
  organizationId: string;
  userIds: string[];
  kind: NotificationKind;
  body: string | null;
  deepLink: string | null;
  dedupeKey: string | null;
};

/** Post-commit generic fan-out for non-dedicated kinds. */
export async function sendKindNotificationEmail(
  input: KindEmailInput,
): Promise<number> {
  if (input.userIds.length === 0) return 0;
  if (!hasGenericEmailChannel(input.kind)) return 0;

  const recipients = await emailRecipients(db, {
    organizationId: input.organizationId,
    kind: input.kind,
    userIds: input.userIds,
  });
  if (recipients.length === 0) return 0;

  const rows = await db
    .select({ userId: User.id, email: User.email })
    .from(Member)
    .innerJoin(User, eq(Member.userId, User.id))
    .where(
      and(
        eq(Member.organizationId, input.organizationId),
        inArray(Member.userId, recipients),
      ),
    );

  const encoded = decodeBody(input.body);
  const subject = CATEGORY_SUBJECTS[metaFor(input.kind).category];
  const appUrl = getAppUrl();
  const org = await db.query.Organization.findFirst({
    columns: { slug: true },
    where: { id: input.organizationId },
  });
  const manageUrl = notificationPreferencesUrl(input.organizationId, org?.slug);

  // Same rotating-identity spam cap as the dedicated senders, keyed by the
  // logical send (kind + dedupe key) so retries do not double-count.
  const cappedEmails = await applyViewVelocityCap({
    linkId: input.organizationId,
    messageKey: `kind:${input.kind}:${input.dedupeKey ?? sha256Hex(input.body ?? "")}`,
    recipientEmails: rows.map((row) => row.email),
  });
  if (!cappedEmails) return 0;
  const allowedEmails = new Set(cappedEmails);

  const outcomes = await Promise.all(
    rows
      .filter((row) => allowedEmails.has(row.email))
      .map(async (row) => {
        try {
          await sendLocalizedEmail({
            idempotencyKey: emailKey(
              "kind-notification",
              input.dedupeKey ?? input.kind,
              hashEmailAnchor(row.email),
            ),
            fromLocalPart: "no-reply",
            to: row.email,
            organizationId: input.organizationId,
            subject,
            listUnsubscribe: manageUrl,
            render: ({ i18n }) => {
              const raw = encoded
                ? notificationBodyText(encoded, i18n)
                : (input.body ?? "");
              const text = plainTextFromRefs(raw);
              return (
                <AuthEmailLayout i18n={i18n}>
                  <AuthEmailHeading>{i18n._(subject)}</AuthEmailHeading>
                  <AuthEmailParagraph>{text}</AuthEmailParagraph>
                  {input.deepLink ? (
                    <EmailCallToAction
                      href={
                        input.deepLink.startsWith("http")
                          ? input.deepLink
                          : `${appUrl}${input.deepLink}`
                      }
                      label={i18n._(OPEN_CTA)}
                    />
                  ) : null}
                  <AuthEmailFootnote>
                    <a href={manageUrl} className="underline">
                      {i18n._(EMAIL_FOOTNOTE)}
                    </a>
                  </AuthEmailFootnote>
                </AuthEmailLayout>
              );
            },
          });
          return 1;
        } catch (error) {
          console.error("kind notification email failed", {
            organizationId: input.organizationId,
            kind: input.kind,
            error: error instanceof Error ? error.message : String(error),
          });
          return 0;
        }
      }),
  );
  return outcomes.reduce<number>((sum, value) => sum + value, 0);
}
