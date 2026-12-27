import { msg } from "@lingui/core/macro";

export const miscMsgs = {
  fallbackOrganization: msg`your organization`,

  bulkReadyPreview: msg`{exportTitle} is ready to download`,
  bulkReadyHeadline: msg`Your export is ready`,
  bulkReadyBody: msg`{exportTitle} is ready. Open Downloads to get the ZIP.`,
  bulkReadyExpiry: msg`Available until {expiresOn}.`,
  bulkReadyExpiryFallback: msg`Available for a limited time in Downloads.`,
  bulkReadyCta: msg`Open Downloads`,
  bulkReadyFootnote: msg`If you didn't request this export, you can ignore this email.`,
  subjectBulkReady: msg`Your export is ready - {exportTitle}`,

  bulkFailedPreview: msg`{exportTitle} didn't complete`,
  bulkFailedHeadline: msg`Your export didn't complete`,
  bulkFailedBody: msg`We couldn't finish {exportTitle}. Start a new export from Downloads.`,
  bulkFailedCta: msg`Open Downloads`,
  subjectBulkFailed: msg`We couldn't finish {exportTitle}`,

  orgGoodbyePreview: msg`Organization deleted`,
  orgGoodbyeHeadline: msg`Your organization has been deleted`,
  orgGoodbyeGreeting: msg`Hey`,
  orgGoodbyeBody1: msg`{organizationName} has been removed from Hvelv as requested.`,
  orgGoodbyeBody2: msg`If you need help organizing a new workspace, migrating documents, or planning your next setup, we'd love to help.`,
  orgGoodbyeBody3: msg`Reply to this email anytime - our team reads every message and will get back to you.`,
  orgGoodbyeCtaSupport: msg`Email support`,
  orgGoodbyeCtaCall: msg`Book a quick call`,
  orgGoodbyeClosing: msg`You're always welcome back.`,
  subjectOrgGoodbye: msg`{organizationName} was deleted on Hvelv`,

  accountGoodbyePreview: msg`We're sorry to see you go`,
  accountGoodbyeHeadline: msg`We're sorry to see you leave`,
  accountGoodbyeGreeting: msg`Hey`,
  accountGoodbyeBody1: msg`Your Hvelv account and personal data have been removed as requested.`,
  accountGoodbyeBody2: msg`If you're moving on or need help organizing your documents elsewhere, we're happy to help - even now that your account is closed.`,
  accountGoodbyeReply: msg`Reply to this email anytime - our team reads every message and will get back to you.`,
  accountGoodbyeClosing: msg`Thank you for using Hvelv. You're welcome back anytime.`,
  subjectAccountGoodbye: msg`We're sorry to see you leave Hvelv`,

  ownershipTransferredPreview: msg`Organization ownership`,
  ownershipHeadline: msg`You are now the owner`,
  ownershipGreeting: msg`Hey`,
  ownershipTransferredBody1: msg`{previousOwnerName} transferred ownership of {organizationName} to you on Hvelv.`,
  ownershipTransferredBody2: msg`As owner you can manage settings, members, and delete the organization. Review your workspace when you have a moment.`,
  ownershipTransferredCta: msg`Open organization`,
  subjectOwnershipTransferred: msg`You are now the owner of {organizationName}`,
} as const;
