import { msg } from "@lingui/core/macro";

import { htmlToPlainText } from "@hvelv/shared/lib/html";
import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  TPL_VAR_CONTENT,
  TPL_VAR_ORG,
  TPL_VAR_SENDER,
  type InviteContext,
} from "@/features/sharing/shared/invitations/shared.ts";
import { sanitizeRichTextHtml } from "@/lib/utils/sanitizeRichTextHtml";

export const LINK_TYPES = [
  "ALL",
  "DOCUMENT",
  "DATAROOM",
  "FILE_REQUEST",
] as const;

export type LinkType = (typeof LINK_TYPES)[number];

export type Example = {
  id: string;
  label: string;
  description: string;
  name: string;
  subject: string;
  body: string;
  linkType: LinkType;
};

type PreviewBody =
  { kind: "html"; content: string } | { kind: "text"; content: string };

const messages = {
  seriesAPitchDeck: msg`Series A Pitch Deck`,
  projectHorizon: msg`Project Horizon - Due Diligence`,
  kycOnboarding: msg`KYC Onboarding`,
  yourOrganization: msg`Your organization`,
  janeSmith: msg`Jane Smith`,

  pitchDeckLabel: msg`Pitch deck`,
  pitchDeckDescription: msg`Share a confidential deck with investors or advisors.`,
  pitchDeckName: msg`Investor pitch deck`,
  shared: msg`shared`,
  withYou: msg`with you`,
  pitchBody1: msg`I've shared our latest pitch deck for your review ahead of our next conversation. It includes updated financials, traction metrics, and our plan for the next 12 months.`,
  pitchBody2: msg`This link is confidential - please keep it within your team and don't forward without checking with`,
  first: msg`first.`,

  dueDiligenceLabel: msg`Due diligence`,
  dueDiligenceDescription: msg`Invite buyers or investors into a diligence data room.`,
  dueDiligenceName: msg`Due diligence data room`,
  invitedYouTo: msg`invited you to`,
  dueDiligenceBody1: msg`We've set up a secure data room for your due diligence on`,
  dueDiligenceBody2: msg`Inside you'll find financial statements, cap table, customer contracts, and product documentation - organized by folder.`,
  dueDiligenceBody3: msg`Access is logged for security. If you need additional materials, reply to this email and`,
  willAddThem: msg`will add them.`,

  kycLabel: msg`KYC upload`,
  kycDescription: msg`Collect IDs, tax forms, or onboarding documents.`,
  kycName: msg`KYC document request`,
  kycSubject: msg`Action needed: upload documents for`,
  kycBody1: msg`To complete your onboarding with`,
  kycBody2: msg`we need a few documents uploaded securely:`,
  kycItem1: msg`Government-issued photo ID`,
  kycItem2: msg`Proof of address (utility bill or bank statement, dated within 90 days)`,
  kycItem3: msg`Completed W-9 or W-8BEN`,
  kycBody3: msg`Use the link below to upload files. Everything is encrypted in transit. If you have questions about what's required, reply to this email.`,

  boardLabel: msg`Board packet`,
  boardDescription: msg`Distribute board or leadership materials before a meeting.`,
  boardName: msg`Board meeting packet`,
  reviewBeforeMeeting: msg`Review before our meeting`,
  boardBody1: msg`The board packet for`,
  boardBody2: msg`is ready for your review. Key sections include the CEO update, budget vs. actuals, and the hiring plan for next quarter.`,
  boardBody3: msg`Please review before the meeting and send any questions to`,
  lookingForward: msg`Looking forward to the discussion.`,

  proposalLabel: msg`Sales proposal`,
  proposalDescription: msg`Send a proposal or statement of work after a sales conversation.`,
  proposalName: msg`Enterprise sales proposal`,
  proposalSubject: msg`Proposal for`,
  proposalBody1: msg`Following our recent conversation, I've shared our formal proposal for`,
  proposalBody2: msg`The document covers scope, deliverables, timeline, and commercial terms. It's valid for 30 days from today's date.`,
  proposalBody3: msg`If you'd like to walk through any section or discuss adjustments, reply to this email or book time with`,
  proposalBody4: msg`We look forward to partnering with your team.`,

  auditLabel: msg`Audit room`,
  auditDescription: msg`Provide auditors or compliance reviewers secure access to records.`,
  auditName: msg`External audit data room`,
  auditSubject: msg`Audit materials for`,
  auditBody1: msg`We've prepared a secure workspace for`,
  auditBody2: msg`with the documents your team requested - general ledger detail, bank reconciliations, revenue schedules, and supporting contracts.`,
  auditBody3: msg`Files are organized by audit period and account. Access is logged. For additional schedules or clarifications, contact`,
  auditBody4: msg`Thank you for your cooperation.`,
} as const;

function toInviteType(scope: LinkType): InviteContext {
  if (scope === "ALL") return "DOCUMENT";
  return scope;
}

function html(...blocks: string[]) {
  return blocks.join("");
}

export function previewVars(scope: LinkType, orgName: string, tr: MsgTr) {
  const inviteType = toInviteType(scope);

  let contentName = tr(messages.seriesAPitchDeck);
  if (inviteType === "DATAROOM") {
    contentName = tr(messages.projectHorizon);
  } else if (inviteType === "FILE_REQUEST") {
    contentName = tr(messages.kycOnboarding);
  }

  return {
    inviteType,
    orgName: orgName || tr(messages.yourOrganization),
    contentName,
    senderName: tr(messages.janeSmith),
    senderEmail: "jane@example.com",
  };
}

export function toPreviewBody(
  body: string,
  canSanitize: boolean,
): PreviewBody | null {
  if (!body.trim()) return null;

  if (canSanitize) {
    const safeHtml = sanitizeRichTextHtml(body);
    if (safeHtml) {
      return { kind: "html", content: safeHtml };
    }
  }

  const plain = htmlToPlainText(body);
  if (!plain.trim()) return null;
  return { kind: "text", content: plain };
}

export function examples(tr: MsgTr): Example[] {
  const org = TPL_VAR_ORG;
  const content = TPL_VAR_CONTENT;
  const sender = TPL_VAR_SENDER;

  return [
    {
      id: "investor-pitch-deck",
      label: tr(messages.pitchDeckLabel),
      description: tr(messages.pitchDeckDescription),
      name: tr(messages.pitchDeckName),
      subject: `${org} ${tr(messages.shared)} "${content}" ${tr(messages.withYou)}`,
      body: html(
        `<p>${tr(messages.pitchBody1)}</p>`,
        `<p>${tr(messages.pitchBody2)} ${sender} ${tr(messages.first)}</p>`,
      ),
      linkType: "DOCUMENT",
    },
    {
      id: "due-diligence-dataroom",
      label: tr(messages.dueDiligenceLabel),
      description: tr(messages.dueDiligenceDescription),
      name: tr(messages.dueDiligenceName),
      subject: `${org} ${tr(messages.invitedYouTo)} "${content}"`,
      body: html(
        `<p>${tr(messages.dueDiligenceBody1)} <strong>${content}</strong>. ${tr(messages.dueDiligenceBody2)}</p>`,
        `<p>${tr(messages.dueDiligenceBody3)} ${sender} ${tr(messages.willAddThem)}</p>`,
      ),
      linkType: "DATAROOM",
    },
    {
      id: "kyc-file-request",
      label: tr(messages.kycLabel),
      description: tr(messages.kycDescription),
      name: tr(messages.kycName),
      subject: `${tr(messages.kycSubject)} "${content}"`,
      body: html(
        `<p>${tr(messages.kycBody1)} ${org}, ${tr(messages.kycBody2)}</p>`,
        `<ul><li>${tr(messages.kycItem1)}</li><li>${tr(messages.kycItem2)}</li><li>${tr(messages.kycItem3)}</li></ul>`,
        `<p>${tr(messages.kycBody3)}</p>`,
      ),
      linkType: "FILE_REQUEST",
    },
    {
      id: "board-packet",
      label: tr(messages.boardLabel),
      description: tr(messages.boardDescription),
      name: tr(messages.boardName),
      subject: `${org}: ${content} ${tr(messages.reviewBeforeMeeting)}`,
      body: html(
        `<p>${tr(messages.boardBody1)} <strong>${content}</strong> ${tr(messages.boardBody2)}</p>`,
        `<p>${tr(messages.boardBody3)} ${sender}. ${tr(messages.lookingForward)}</p>`,
      ),
      linkType: "ALL",
    },
    {
      id: "sales-proposal",
      label: tr(messages.proposalLabel),
      description: tr(messages.proposalDescription),
      name: tr(messages.proposalName),
      subject: `${org} ${tr(messages.proposalSubject)} "${content}"`,
      body: html(
        `<p>${tr(messages.proposalBody1)} <strong>${content}</strong>.</p>`,
        `<p>${tr(messages.proposalBody2)}</p>`,
        `<p>${tr(messages.proposalBody3)} ${sender}. ${tr(messages.proposalBody4)}</p>`,
      ),
      linkType: "DOCUMENT",
    },
    {
      id: "external-audit-dataroom",
      label: tr(messages.auditLabel),
      description: tr(messages.auditDescription),
      name: tr(messages.auditName),
      subject: `${org} ${tr(messages.auditSubject)} "${content}"`,
      body: html(
        `<p>${tr(messages.auditBody1)} <strong>${content}</strong> ${tr(messages.auditBody2)}</p>`,
        `<p>${tr(messages.auditBody3)} ${sender}. ${tr(messages.auditBody4)}</p>`,
      ),
      linkType: "DATAROOM",
    },
  ];
}

export const linkInvitationUiMessages = {
  retryFailuresButton: msg`{count, plural, one {Retry # failure} other {Retry # failures}}`,
};
