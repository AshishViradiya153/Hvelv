import { msg } from "@lingui/core/macro";

import { sharedEmailMsgs } from "./emailMessages";

export const billingMsgs = {
  intervalMonthly: msg`Monthly`,
  intervalAnnual: msg`Annual`,

  manageBillingCta: msg`Manage billing`,
  viewBillingCta: msg`View billing`,
  updateBillingCta: msg`Update billing`,

  activatedPreview: msg`Your subscription is active`,
  activatedHeadline: msg`Your {planName} plan is active`,
  activatedBody1: msg`Your organization {orgName} is now on the {planName} plan ({intervalLabel}).`,
  activatedBody2: msg`You will also receive a payment receipt from Stripe for your records.`,
  activatedClosing: msg`Thanks for subscribing to Hvelv.`,
  subjectActivated: msg`Your {planName} plan is now active`,

  planChangedPreview: msg`Your plan was updated`,
  planChangedHeadline: msg`Your plan is now {planName}`,
  planChangedBody: msg`{orgName} is now on the {planName} plan ({intervalLabel}). Changes apply to your current billing period.`,
  planChangedClosing: msg`Thanks for using Hvelv.`,
  subjectPlanChanged: msg`Your plan was updated to {planName}`,

  cancelScheduledPreview: msg`Cancellation scheduled`,
  cancelScheduledHeadline: msg`Your {planName} plan will cancel`,
  cancelScheduledBody: msg`Your subscription for {orgName} is scheduled to end on {periodEnd}. You keep full access until then.`,
  cancelScheduledClosing: msg`You can continue your plan anytime before it ends.`,
  subjectCancelScheduled: msg`Your {planName} plan will cancel on {periodEnd}`,

  endedPreview: msg`Your subscription has ended`,
  endedHeadline: msg`Your {planName} plan has ended`,
  endedBody1: msg`The subscription for {orgName} has ended. This workspace is no longer available until you subscribe again.`,
  endedBody2: msg`Your data is still saved. Subscribe anytime to restore access.`,
  endedClosing: sharedEmailMsgs.hopeToSeeYouBack,
  subjectEnded: msg`Your {planName} plan has ended`,

  paymentRecoveredPreview: msg`Payment received`,
  paymentRecoveredHeadline: msg`Your payment was successful`,
  paymentRecoveredBody: msg`Payment for {orgName} ({planName} plan) was received. Full access is restored.`,
  paymentRecoveredClosing: msg`Thanks for updating your billing.`,
  subjectPaymentRecovered: msg`Payment received for {orgName}`,

  renewalPreview: msg`Your plan renews soon`,
  renewalHeadline: msg`Your {planName} plan renews on {periodEnd}`,
  renewalBody: msg`The {planName} plan for {orgName} renews on {periodEnd}. Your card on file will be charged unless you cancel before then.`,
  renewalCta: msg`Manage billing`,
  subjectRenewal: msg`{orgName}: your {planName} plan renews on {periodEnd}`,
};

export function intervalLabelMsg(interval: "month" | "year") {
  return interval === "year"
    ? billingMsgs.intervalAnnual
    : billingMsgs.intervalMonthly;
}
