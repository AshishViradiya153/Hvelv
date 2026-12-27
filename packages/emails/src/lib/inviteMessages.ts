import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type { InviteContext } from "./types";

export const inviteMsgs = {
  previewDocument: msg`You've been sent a document`,
  previewDataroom: msg`You've been invited to a dataroom`,
  previewFileRequest: msg`Upload request`,
  previewReminder: msg`Reminder: shared content waiting`,

  headlineDocument: msg`{senderName} shared "{contentName}" with you`,
  headlineDataroom: msg`{senderName} invited you to "{contentName}"`,
  headlineFileRequest: msg`{senderName} requested files for "{contentName}"`,
  headlineReminder: msg`Reminder: "{contentName}" is waiting for you`,

  greeting: msg`Hi,`,
  customMessageLabel: msg`Message from {senderName}:`,

  ctaOpenDocument: msg`View document`,
  ctaOpenDataroom: msg`Open dataroom`,
  ctaUpload: msg`Upload files`,
  ctaReminder: msg`Open now`,

  securityEmailRequired: msg`This link requires your email to access.`,
  securityOtp: msg`You will need to verify your email with a one-time code.`,
  securityPassword: msg`A password is required to access this content.`,
  securityNda: msg`You must accept an agreement before viewing.`,
  securityExpires: msg`Access expires on {date}.`,

  sentBy: msg`Sent by {senderName} ({senderEmail}) via {organizationName}.`,
  fallbackLinkLabel: msg`Or copy this link:`,

  subjectDocument: msg`{organizationName} shared "{contentName}" with you`,
  subjectDataroom: msg`{organizationName} invited you to "{contentName}"`,
  subjectFileRequest: msg`Action needed: upload documents for "{contentName}"`,
  subjectReminder: msg`Reminder: {contentName} - {organizationName}`,
} as const;

type InviteEmailMsg = (typeof inviteMsgs)[keyof typeof inviteMsgs];

export function inviteEmailCopy(
  linkTypeContext: InviteContext,
  isReminder = false,
): {
  headline: InviteEmailMsg;
  preview: InviteEmailMsg;
  subject: InviteEmailMsg;
} {
  if (isReminder) {
    return {
      headline: inviteMsgs.headlineReminder,
      preview: inviteMsgs.previewReminder,
      subject: inviteMsgs.subjectReminder,
    };
  }
  if (linkTypeContext === "FILE_REQUEST") {
    return {
      headline: inviteMsgs.headlineFileRequest,
      preview: inviteMsgs.previewFileRequest,
      subject: inviteMsgs.subjectFileRequest,
    };
  }
  if (linkTypeContext === "DATAROOM") {
    return {
      headline: inviteMsgs.headlineDataroom,
      preview: inviteMsgs.previewDataroom,
      subject: inviteMsgs.subjectDataroom,
    };
  }
  return {
    headline: inviteMsgs.headlineDocument,
    preview: inviteMsgs.previewDocument,
    subject: inviteMsgs.subjectDocument,
  };
}

export function invitationCtaLabel(
  i18n: I18n,
  linkTypeContext: InviteContext,
  isReminder = false,
): string {
  const t = msgTr(i18n);
  if (isReminder) return t(inviteMsgs.ctaReminder);
  if (linkTypeContext === "FILE_REQUEST") return t(inviteMsgs.ctaUpload);
  if (linkTypeContext === "DATAROOM") return t(inviteMsgs.ctaOpenDataroom);
  return t(inviteMsgs.ctaOpenDocument);
}
