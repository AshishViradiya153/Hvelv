import "server-only";

import { APIError } from "better-auth/api";

import { db, eq } from "@hvelv/db";
import { Invitation } from "@hvelv/db/schema";
import { authMsgs as authEmailMsg } from "@hvelv/emails/lib/authMessages";
import OrganizationInvitation from "@hvelv/emails/templates/orgInvitation";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { emailI18nFor } from "@/lib/emails/i18n";
import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { sendEmail } from "@/lib/emails/sender";
import { getAppOrigin, isProduction } from "@/lib/env/envAccessors";

import { assertAppleConfig } from "./authProviders";

export const sendInvitationEmail = async (data: {
  id: string;
  email: string;
  inviter: {
    user: {
      name: string;
      email: string;
    };
  };
  organization: {
    id: string;
    name: string;
  };
  role?: string | undefined;
  /** Raw invite token (email possession proof); omitted only for legacy callers. */
  token?: string | undefined;
}) => {
  const baseUrl = getAppOrigin();
  const organization = await db.query.Organization.findFirst({
    columns: { slug: true },
    where: { id: data.organization.id },
  });
  if (!organization?.slug) {
    console.error("❌ Organization slug not found for invitation:", data.id);
    throw new APIError("INTERNAL_SERVER_ERROR", {
      message: "Organization slug not found",
    });
  }
  const inviteLink = `${baseUrl}/organization/${organization.slug}?invite=1&invitationId=${encodeURIComponent(data.id)}&email=${encodeURIComponent(data.email)}${data.token ? `&inviteToken=${encodeURIComponent(data.token)}` : ""}`;
  if (isProduction()) {
    try {
      const i18n = await emailI18nFor({ email: data.email });
      const t = msgTr(i18n);
      const { id: resendId } = await sendEmail({
        fromLocalPart: "notifications",
        to: data.email,
        subject: t(authEmailMsg.inviteSubject, {
          organizationName: data.organization.name,
        }),
        react: OrganizationInvitation({
          i18n,
          invitedByUsername: data.inviter.user.name || data.inviter.user.email,
          invitedByEmail: data.inviter.user.email,
          organizationName: data.organization.name,
          inviteLink,
          role: data.role,
        }),
        // Token-scoped key: a resend (rotated token) must not dedupe away.
        idempotencyKey: data.token
          ? emailKey("org-invite", data.id, hashEmailAnchor(data.token))
          : emailKey("org-invite", data.id),
      });
      // Bounce-webhook join key; best-effort, never fails the invite.
      if (resendId) {
        await db
          .update(Invitation)
          .set({ resendId })
          .where(eq(Invitation.id, data.id))
          .catch((error: unknown) => {
            console.error("Failed to persist invite resendId:", {
              invitationId: data.id,
              error,
            });
          });
      }
      console.warn(`✅ Invitation sent to ${hashEmailAnchor(data.email)}`);
    } catch (error) {
      console.error("❌ Failed to send invitation email:", error);
      throw new APIError("INTERNAL_SERVER_ERROR", {
        message: "Failed to send invitation email",
      });
    }
  } else {
    console.warn("🚀 DEVELOPMENT MODE - Invitation link (copy this to test):");
    console.warn("🔗", inviteLink);
  }
};
assertAppleConfig();
