import { msg } from "@lingui/core/macro";

import type { PlanKey } from "@hvelv/stripe/catalog";

import { sharedEmailMsgs } from "./emailMessages";

export const trialMsgs = {
  workspaceCta: msg`Open your workspace`,
  founderCallCta: msg`Book a call`,
  greeting: msg`Hi {name},`,
  greetingFallback: msg`Hi,`,

  startedPreview: msg`Full access for the next {trialDays} days`,
  startedHeadline: msg`Your {planName} plan trial is active`,
  startedBody1: msg`You have full access to all {planName} features for the next {trialDays} days.`,
  startedBody2: msg`Your trial ends on {trialEndsAt}.`,
  startedHelpTitle: msg`Need help getting set up?`,
  startedHelpBody: msg`Book a quick call with our founder team - we're happy to help you migrate documents, configure permissions, or plan your workspace.`,
  startedClosing: msg`Welcome to Hvelv.`,
  subjectStarted: msg`Your {planName} plan trial has started`,

  endingSoonPreview: msg`Subscribe to keep your workspace and data`,
  endingSoonHeadline: msg`Your trial ends soon`,
  endingSoonBody1: msg`Your free trial for {organizationName} ends on {trialEndsAt}.`,
  endingSoonBody2: msg`To keep full access and everything you've built, continue with a plan before then.`,
  endingSoonBody3: msg`If you do nothing, we'll pause the workspace and keep your data for {retentionDays} days. You won't be charged unless you subscribe.`,
  endingSoonCta: msg`Keep your workspace`,
  subjectEndingSoon: msg`{organizationName}: your trial ends on {trialEndsAt}`,

  convertingPreview: msg`Your trial converts soon — no action needed`,
  convertingHeadline: msg`Your {planName} trial ends in {days} days`,
  convertingBody1: msg`Your free trial for {organizationName} ends on {trialEndsAt}.`,
  convertingBody2: msg`Your card on file will be charged for the {planName} plan unless you cancel before then.`,
  convertingCta: msg`Manage your subscription`,
  subjectConverting: msg`{organizationName}: your trial converts on {trialEndsAt}`,

  retentionWarningPreview: msg`Subscribe by {deleteAt} to keep your data`,
  retentionWarningHeadline: msg`Final notice: your workspace will be deleted`,
  retentionWarningBody1: msg`Your free trial for {organizationName} ended without a subscription. We'll permanently delete this workspace and all of its data on {deleteAt}.`,
  retentionWarningBody2: msg`This is your last chance to keep everything you've built. Choose a plan before that date - you won't be charged unless you subscribe.`,
  retentionWarningCta: msg`Subscribe to keep your workspace`,
  subjectRetentionWarning: msg`Final notice: {organizationName} will be deleted on {deleteAt}`,

  retentionDeletedPreview: msg`Your trial retention period has ended`,
  retentionDeletedHeadline: msg`Your workspace has been deleted`,
  retentionDeletedBody1: msg`{organizationName} and all of its data have been permanently removed from Hvelv because the trial ended without a subscription.`,
  retentionDeletedBody2: msg`You're welcome to create a new workspace anytime. If you have questions, reply to this email - we read every message.`,
  retentionDeletedClosing: msg`You're always welcome back.`,
  subjectRetentionDeleted: msg`{organizationName} was deleted on Hvelv`,

  endedPreview: msg`Subscribe within {retentionDays} days to restore access`,
  endedHeadline: msg`Your {planName} plan trial has ended`,
  endedBody1: msg`The trial for {organizationName} ended without a subscription. This workspace is paused until you subscribe.`,
  endedBody2: msg`We'll keep your data for {retentionDays} days. Subscribe anytime in that window to restore full access. After that, the workspace and its data will be permanently deleted.`,
  endedHelpTitle: msg`Need help choosing a plan?`,
  endedHelpBody: msg`Reply to this email or book a quick call - we're happy to help you pick the right plan.`,
  endedCta: msg`Subscribe to restore access`,
  endedClosing: sharedEmailMsgs.hopeToSeeYouBack,
  subjectEnded: msg`{organizationName}: your {planName} trial has ended`,

  planPersonal: msg`Personal`,
  planPro: msg`Pro`,
  planBusiness: msg`Business`,
  planBusinessPlus: msg`Business+`,
  planAdvanced: msg`Advanced`,
};

export function planNameMsg(planKey: PlanKey) {
  switch (planKey) {
    case "personal":
      return trialMsgs.planPersonal;
    case "pro":
      return trialMsgs.planPro;
    case "business":
      return trialMsgs.planBusiness;
    case "businessPlus":
      return trialMsgs.planBusinessPlus;
    case "advanced":
      return trialMsgs.planAdvanced;
    default:
      return trialMsgs.planPersonal;
  }
}
