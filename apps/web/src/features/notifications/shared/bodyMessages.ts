import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";

import type { NotificationBodyKey } from "./bodies";

const used = "used";
const seats = "seats";
const days = "days";
const attempts = "attempts";
const viewer = "viewer";
const room = "room";
const text = "text";
const title = "title";
const status = "status";
const day = "day";
const email = "email";
const role = "role";
const member = "member";
const org = "org";
const domain = "domain";
const count = "count";
const events = "events";
const name = "name";
const target = "target";
const document = "document";
const names = "names";
const from = "from";
const to = "to";
const event = "event";
const limit = "limit";
const pool = "pool";

/** Localized notification bodies; keys live in bodies.ts so it stays testable. */
export const notificationBodyMsgs: Record<
  NotificationBodyKey,
  MessageDescriptor
> = {
  trialEnding: msg`Your trial ends in ${plural(days, { one: "# day", other: "# days" })}. Add a payment method to keep your workspace running.`,
  trialEnded: msg`Choose a plan to restore full access.`,
  activated: msg`Your subscription is active.`,
  planChanged: msg`Your plan was updated.`,
  cancelScheduled: msg`Your subscription will cancel at the end of the period.`,
  ended: msg`Your subscription has ended.`,
  paymentRecovered: msg`Your payment was received and access is restored.`,
  accessDenied: msg`We could not confirm your payment method after ${plural(attempts, { one: "# attempt", other: "# attempts" })}. Access is paused until billing is reachable.`,
  seatLimit: msg`${used} of ${seats} seats in use. Add seats to invite more members.`,
  documentStorageLimit: msg`${used} of ${limit} documents used in ${pool}. Upgrade to upload more.`,
  documentProcessingFailed: msg`${document} could not be processed. Retry processing or contact support.`,
  domainVerified: msg`${domain} is now verified and active for your links.`,
  paymentFailed: msg`We couldn't process your latest payment. Update your billing details to keep your workspace active.`,
  questionAsked: msg`${room} · ${text}`,
  questionAnswered: msg`${room} · ${text}`,
  questionStatus: msg`Question ${status} · ${room} · ${text}`,
  questionAssigned: msg`${room} · ${text}`,
  submissionReceived: msg`${room} · ${title}`,
  submissionApproved: msg`${room} · ${title}`,
  submissionRejected: msg`${room} · ${title}`,
  taskAssigned: msg`${room} · ${title}`,
  taskCommented: msg`${room} · ${title}`,
  taskMentioned: msg`You were mentioned in ${room} · ${title}`,
  taskDue: msg`Task due ${day} · ${room} · ${title}`,
  taskOverdue: msg`${room} · ${title}`,
  taskStatus: msg`Task ${status} · ${room} · ${title}`,
  passkeyAdded: msg`A new passkey was added to your account. If this wasn't you, review your account security immediately.`,
  passkeyRemoved: msg`A passkey was removed from your account. If this wasn't you, review your account security immediately.`,
  twoFactorEnabled: msg`Two-factor authentication was enabled on your account. If this wasn't you, review your account security immediately.`,
  twoFactorDisabled: msg`Two-factor authentication was disabled on your account. If this wasn't you, review your account security immediately.`,
  twoFactorBackupCodesRegenerated: msg`New two-factor backup codes were generated for your account, and the previous codes no longer work. If this wasn't you, review your account security immediately.`,
  twoFactorRecoveryIssued: msg`A two-factor recovery code was issued for your account by an organization admin. If you didn't lose your authenticator, tell your admin right away.`,
  twoFactorResetByRecovery: msg`Two-factor authentication was reset on your account with a recovery code, and all sessions were signed out. Sign in and set up two-factor authentication again. If this wasn't you, review your account security immediately.`,
  apiKeyMemberRemoved: msg`API keys created by a removed member keep working: ${names}. Revoke any that should not.`,
  apiKeyMemberDemoted: msg`API keys created by a demoted member keep working: ${names}. Revoke any that should not.`,
  apiKeyCreated: msg`API key ${name} was created. If this wasn't you, revoke the key immediately.`,
  apiKeyAccessChanged: msg`API key ${name} was given more access. If this wasn't you, revoke the key immediately.`,
  apiKeyRevoked: msg`API key ${name} was revoked. If this wasn't you, review who has access to your workspace.`,
  securityEventAdmin: msg`A security setting on ${name}'s account changed: ${event}. If this wasn't them, ask them to review their account security.`,
  onboardingCreateLink: msg`Create your first link: Share a document or dataroom to start tracking engagement.`,
  onboardingInvite: msg`Invite your team: Workspaces with teammates get value faster. Invite someone to collaborate.`,
  onboardingShareLink: msg`Share a link to get your first views: Your links have no views yet. Send one to a client or prospect.`,
  fileUploadedSingle: msg`${viewer} uploaded a file in ${target}`,
  fileUpdatedSingle: msg`${viewer} updated a file in ${target}`,
  fileDeletedSingle: msg`${viewer} deleted a file in ${target}`,
  fileUploadedBatch: msg`${viewer} uploaded ${count} files in ${target}`,
  fileUpdatedBatch: msg`${viewer} updated ${count} files in ${target}`,
  fileDeletedBatch: msg`${viewer} deleted ${count} files in ${target}`,
  fileUploadedSinglePending: msg`${viewer} uploaded a file in ${target}. It stays hidden from the room's links until you share it.`,
  fileUpdatedSinglePending: msg`${viewer} updated a file in ${target}. It stays hidden from the room's links until you share it.`,
  fileUploadedBatchPending: msg`${viewer} uploaded ${count} files in ${target}. They stay hidden from the room's links until you share them.`,
  fileUpdatedBatchPending: msg`${viewer} updated ${count} files in ${target}. They stay hidden from the room's links until you share them.`,
  inviteBounced: msg`Invitation to ${email} bounced. The address looks invalid — fix it and resend.`,
  memberRoleChanged: msg`Your role is now ${role}`,
  memberJoined: msg`${member} joined ${org}`,
  memberRemoved: msg`${member} was removed from ${org}`,
  roomMemberAdded: msg`${viewer} was added to ${room}`,
  roomMemberRemoved: msg`${viewer} was removed from ${room}`,
  roomAccessLostYou: msg`You lost access to ${room}`,
  roomAccessRegainedYou: msg`You regained access to ${room}`,
  roomAccessLostMember: msg`${member} lost access to ${room}`,
  roomAccessRegainedMember: msg`${member} regained access to ${room}`,
  roomArchived: msg`${room} was archived`,
  roomRestored: msg`${room} was restored`,
  documentRestoredVersion: msg`${name} · v${from} → v${to}`,
  deadLettered: msg`${plural(count, { one: "# webhook event", other: "# webhook events" })} could not be delivered. Events exhausted relay attempts and were dropped. Check the webhook endpoints.`,
  deadLetteredEvents: msg`${plural(count, { one: "# webhook event", other: "# webhook events" })} could not be delivered. Events ${events} exhausted relay attempts and were dropped. Check the webhook endpoints.`,
  domainInvalid: msg`Domain ${domain} has been invalid for ${plural(days, { one: "# day", other: "# days" })}. Check your DNS records to restore branded links.`,
  domainRemoved: msg`Domain ${domain} was removed.`,
  linkDeactivated: msg`Link deactivated · ${name}`,
  linkArchived: msg`Link archived · ${name}`,
  linkRevoked: msg`Invitation revoked · ${name}`,
  linkExpiringToday: msg`Link expires today. Extend or replace ${name} before it stops working.`,
  linkExpiring: msg`Link expires in ${plural(days, { one: "# day", other: "# days" })}. Extend or replace ${name} before it stops working.`,
  linkExpired: msg`${name} has expired. Extend or replace the link to restore access.`,
  contentViewed: msg`${viewer} viewed ${target}`,
  contentDownloaded: msg`${viewer} downloaded ${target}`,
  collectOpened: msg`${viewer} opened ${target}`,
  agreementAccepted: msg`${viewer} accepted ${document}`,
  agreementAcceptedRoom: msg`${viewer} accepted ${document} in ${room}`,
  // Data-only bodies: the value is data (title/URL/ref), not prose.
  /* eslint-disable lingui/no-single-variables-to-translate */
  bulkExportReady: msg`${title}`,
  bulkExportFailed: msg`${title}`,
  webhookDisabledBody: msg`${name}`,
  campaignDone: msg`${name}`,
  /* eslint-enable lingui/no-single-variables-to-translate */
};

/** Common board/QA status tokens, stored raw and localized at render. */
const STATUS_MSGS: Record<string, MessageDescriptor> = {
  OPEN: msg`open`,
  IN_PROGRESS: msg`in progress`,
  ANSWERED: msg`answered`,
  CLOSED: msg`closed`,
  COMPLETE: msg`complete`,
  COMPLETED: msg`completed`,
  CANCELLED: msg`cancelled`,
  PENDING: msg`pending`,
  DONE: msg`done`,
  BLOCKED: msg`blocked`,
  RESOLVED: msg`resolved`,
};

/** Third-person audit phrases for security alerts, keyed by the user's
 * first-person body key (the server stores the enum, not English prose). */
const SECURITY_EVENT_MSGS: Partial<
  Record<NotificationBodyKey, MessageDescriptor>
> = {
  passkeyAdded: msg`a passkey was added`,
  passkeyRemoved: msg`a passkey was removed`,
  twoFactorEnabled: msg`two-factor authentication was enabled`,
  twoFactorDisabled: msg`two-factor authentication was disabled`,
  twoFactorBackupCodesRegenerated: msg`two-factor backup codes were regenerated`,
  twoFactorRecoveryIssued: msg`a two-factor recovery code was issued`,
  twoFactorResetByRecovery: msg`two-factor authentication was reset`,
  apiKeyCreated: msg`an API key was created`,
  apiKeyAccessChanged: msg`an API key was given more access`,
  apiKeyRevoked: msg`an API key was revoked`,
};

const ROLE_MSGS: Record<string, MessageDescriptor> = {
  OWNER: msg`owner`,
  ADMIN: msg`admin`,
  MEMBER: msg`member`,
};

const UNKNOWN_USER = msg`a user`;
const GENERIC_SECURITY_EVENT = msg`a security setting changed`;
const LIBRARY_POOL = msg`your document library`;

function localizeStatus(status: string, i18n: I18n): string {
  const token = status
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  const descriptor = STATUS_MSGS[token];
  // Legacy rows stored humanized prose; keep it readable when unknown.
  return descriptor
    ? i18n._(descriptor)
    : status.toLowerCase().replace(/_/g, " ");
}

/** Localizes enum-like body values before they are interpolated. */
export function localizeBodyValues(
  key: NotificationBodyKey,
  values: Record<string, string | number>,
  i18n: I18n,
): Record<string, string | number> {
  const out = { ...values };
  if (
    (key === "questionStatus" || key === "taskStatus") &&
    typeof out["status"] === "string"
  ) {
    out["status"] = localizeStatus(out["status"], i18n);
  }
  if (key === "memberRoleChanged" && typeof out["role"] === "string") {
    const token = out["role"]
      .trim()
      .toUpperCase()
      .replace(/[\s-]+/g, "_");
    const descriptor = ROLE_MSGS[token];
    out["role"] = descriptor
      ? i18n._(descriptor)
      : out["role"].toLowerCase().replace(/_/g, " ");
  }
  if (key === "documentStorageLimit" && out["pool"] === "__library__") {
    out["pool"] = i18n._(LIBRARY_POOL);
  }
  if (key === "securityEventAdmin") {
    if (typeof out["event"] === "string") {
      out["event"] = i18n._(
        SECURITY_EVENT_MSGS[out["event"] as NotificationBodyKey] ??
          GENERIC_SECURITY_EVENT,
      );
    }
    if (typeof out["name"] === "string" && out["name"].trim() === "") {
      out["name"] = i18n._(UNKNOWN_USER);
    }
  }
  return out;
}

/** One render path for stored bodies (feed, bell, email). */
export function notificationBodyText(
  encoded: {
    key: NotificationBodyKey;
    values: Record<string, string | number>;
  },
  i18n: I18n,
): string {
  return i18n._(
    notificationBodyMsgs[encoded.key].id,
    localizeBodyValues(encoded.key, encoded.values, i18n),
  );
}
