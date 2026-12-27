"use client";

import { useMemo } from "react";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";

import type { PlanKey } from "@hvelv/stripe/catalog";

import { usePlanLabels } from "@/features/billing/components/plans";
import type { TrialTimeLeft } from "@/features/billing/shared/subscriptions/trial/times.ts";

export function useBillingMsgs() {
  const { t } = useLingui();
  const { trialPlanTitles } = usePlanLabels();

  return useMemo(
    () => ({
      pageTitle: t`Billing and invoice`,
      pageSubtitle: t`Manage your plan and billing`,
      trialPlanTitle: (planKey: PlanKey) => trialPlanTitles[planKey],
      monthlyBadge: t`Monthly`,
      annualBadge: t`Annual`,
      perMonth: t`/month`,
      perYear: t`/year`,
      trialEndsOn: (date: string) => t`Your trial ends on ${date}.`,
      trialEndedOn: (date: string) => t`Your trial ended on ${date}.`,
      autoRenewsOn: (date: string) =>
        t`Your subscription will auto renew on ${date}.`,
      cancelsOn: (date: string) => t`Your subscription will cancel on ${date}.`,
      formatTrialTimeLeft: (left: TrialTimeLeft) =>
        left.unit === "day"
          ? plural(left.value, {
              one: "# day left",
              other: "# days left",
            })
          : plural(left.value, {
              one: "# hour left",
              other: "# hours left",
            }),
      updatePlan: t`Update plan`,
      addCardDetailsCta: t`Add card`,
      viewPlansCta: t`View plans`,
      getPlanCta: t`Get plan`,
      startTrialCta: t`Start trial`,
      trialAddCardBanner: (endsDate: string, planLabel: string) =>
        t`Trial ends ${endsDate}. Add a card to keep the ${planLabel} after the trial.`,
      trialHasCardBanner: (endsDate: string, planLabel: string) =>
        t`Trial ends ${endsDate}. Your ${planLabel} will start automatically.`,
      trialActiveBanner: (endsDate: string, planLabel: string) =>
        t`Trial ends ${endsDate}. Your ${planLabel} trial is active.`,
      trialCancelBanner: (endsDate: string, planLabel: string) =>
        t`Trial ends ${endsDate}. Your ${planLabel} is set to cancel - you will not be charged.`,
      trialEndedSubscribe: (endsDate: string, planLabel: string) =>
        t`Trial ended ${endsDate}. Get a plan to keep the ${planLabel}`,
      trialEndedSubscribeShort: (planLabel: string) =>
        t`Get a plan to keep the ${planLabel}`,
      convertToYearlyTitle: t`Save by switching to yearly`,
      convertToYearlyCta: t`Switch to yearly`,
      paymentIssueTitle: t`Payment issue`,
      paymentIssueDescription: t`We could not process your last payment. Update billing to restore access.`,
      completePayment: t`Complete payment`,
      expiredBadge: t`Expired`,
      subscriptionEndedBadge: t`Ended`,
      subscriptionEndedTitle: t`Resubscribe to restore access`,
      subscriptionEndedPromptBody: t`Your subscription has ended. Pick a plan to use your workspace again.`,
      trialEndedPromptTitle: t`Subscribe to keep your workspace`,
      trialEndedPromptBody: t`Your data is still saved. Pick a plan to restore full access.`,
      noActivePlan: t`No plan yet`,
      noActivePlanDescription: t`Finish setup to start a free trial or subscribe. Your workspace stays locked until then.`,
      loadError: t`Could not load billing information.`,
      retry: t`Try again`,
      upcomingPlanNotice: (plan: string, date: string) =>
        t`Your plan will change to ${plan} on ${date}.`,
      upcomingIntervalNotice: (date: string) =>
        t`Your billing will switch to monthly on ${date}.`,
      upcomingSeatsNotice: (date: string) =>
        t`Your seat reduction takes effect on ${date}.`,
      upcomingPrivateS3Notice: (date: string) =>
        t`Private S3 storage ends on ${date}.`,
      cancelScheduledChange: t`Cancel scheduled change`,
      cancelScheduledPlan: t`Cancel plan switch`,
      cancelScheduledInterval: t`Cancel interval switch`,
      scheduleReleased: t`Scheduled change canceled.`,
      scheduleReleaseError: t`Could not cancel the scheduled change. Please try again.`,
      syncBilling: t`Sync from Stripe`,
      syncSuccess: t`Billing status is up to date.`,
      syncNoSubscription: t`No Stripe subscription to sync yet.`,
      syncError: t`Could not sync billing. Please try again.`,
      paymentTitle: t`Payment`,
      paymentDescription: t`Update your payment details in Stripe.`,
      manageInStripe: t`Manage in Stripe`,
      processing: t`Processing…`,
      invoicesTitle: t`Invoices`,
      invoicesEmpty: t`No invoices yet. Your first invoice will appear here after checkout.`,
      loadMoreInvoices: t`Load more invoices`,
      grandfatheredNotice: (
        customDomainLinks: number,
        indexFileLinks: number,
        notificationLinks: number,
      ) =>
        t`Some links still use features from a previous plan (${customDomainLinks} custom-domain, ${indexFileLinks} index-file, ${notificationLinks} notification links). Index files and notifications are paused on your current plan; custom domains keep working until the link is edited. Security settings such as watermarks, screenshot protection, allow lists, and expiry stay on.`,
      invoicesLoadError: t`Invoices could not be loaded. Please try again.`,
      invoiceDate: t`Date`,
      invoicePlan: t`Plan`,
      invoiceStatus: t`Status`,
      invoiceAmount: t`Amount`,
      invoiceLink: t`Invoice`,
      viewInvoice: t`View`,
      invoiceYear: t`Year`,
      cancelTitle: t`Cancel`,
      cancelDescription: (date: string) =>
        t`Your plan stays active until ${date}.`,
      cancelDescriptionDefault: t`Your plan stays active until this billing period ends.`,
      cancelTrialDescription: (date: string) =>
        t`Your trial continues until ${date}. After that your plan cancels and you will not be charged.`,
      trialCancelDescription: t`Your trial continues until it ends. After that your plan cancels and you will not be charged.`,
      cancelAction: t`Cancel`,
      continueTitle: t`Continue plan`,
      continueDescription: (date: string) =>
        t`Your plan is scheduled to end on ${date}. Continue your subscription to keep full access.`,
      continueDescriptionDefault: t`Your plan is scheduled to end at the close of this billing period. Continue your subscription to keep full access.`,
      continueTrialDescription: (date: string) =>
        t`Your trial is set to cancel on ${date} with no charge. Continue to keep the plan and start billing when the trial ends.`,
      trialDescriptionDefault: t`Your trial is set to cancel with no charge. Continue to keep the plan and start billing when the trial ends.`,
      continueAction: t`Continue plan`,
      continuePlanSuccess: t`Your subscription will renew at the end of this billing period.`,
      continueTrialSuccess: t`Cancellation removed. Your plan will start automatically when the trial ends.`,
      continuePlanError: t`Could not continue plan.`,
      checkoutSuccess: t`Checkout complete. Your subscription will update shortly.`,
      checkoutSyncing: t`Payment received. Waiting for your subscription to update…`,
      checkoutSyncTimeout: t`Payment received. Your subscription is still updating — refresh in a moment.`,
      checkoutCanceled: t`Checkout canceled.`,
      checkoutError: t`Could not start checkout.`,
      updatePlanError: t`Could not update plan.`,
      updatePlanCurrencyError: t`Currency cannot be changed on an active subscription.`,
      updatePlanSuccess: t`Your plan was updated.`,
      updatePlanDeferred: t`Your plan will change at the end of the current billing period.`,
      updatePlanPaymentIssue: t`Complete payment in Stripe to apply your plan change.`,
      portalError: t`Could not open billing portal.`,
      popupBlocked: t`Allow pop-ups for this site, then try again.`,
      billingDisabled: t`Billing is not configured in this environment.`,
      contactAdminForBilling: t`Only admins can change billing. Contact an admin to manage the plan, seats, or payment method.`,
      addonsTitle: t`Add-ons`,
      seatsSummary: (total: number, extra: number, rate: string) =>
        t`${total} users · +${extra} extra · ${rate} per extra seat`,
      seatsIncludedSummary: (total: number, rate: string) =>
        t`${total} users · ${rate} per extra seat`,
      addSeats: t`Add seats`,
      addSeatsDialogTitle: t`Add extra seats`,
      addSeatsDialogDescription: t`Choose how many extra user seats to add. You will be charged a prorated amount for the current billing period.`,
      trialSeatsDescription: t`Choose how many extra user seats to add. Seat changes apply right away, including during your trial.`,
      seatStepLabel: t`extra seats`,
      seatIncludedHint: (included: number) =>
        plural(included, {
          one: "# user included in your plan. Extra seats are billed as add-ons.",
          other:
            "# users included in your plan. Extra seats are billed as add-ons.",
        }),
      quickAddLabel: t`Quick add`,
      quickAddSeats: (count: number) => t`+${count}`,
      seatAddSummary: (totalUsers: number, extra: number, added: number) =>
        plural(added, {
          one: `${totalUsers} users total (${extra} extra) · +# seat today (prorated)`,
          other: `${totalUsers} users total (${extra} extra) · +# seats today (prorated)`,
        }),
      addSeatsConfirm: t`Add seats`,
      reduceSeatsButton: t`Reduce seats`,
      reduceSeatsDialogTitle: t`Reduce extra seats`,
      reduceSeatsDescription: t`Choose the extra seat count you want. The reduction applies right away and is credited on your next invoice.`,
      reduceSeatsDescriptionTrial: t`Choose the extra seat count you want. The reduction applies right away.`,
      reduceSeatStepLabel: t`extra seats after reduction`,
      reduceSeatsEffective: t`Takes effect immediately. The reduction is credited on your next invoice.`,
      reduceSeatsEffectiveTrial: t`Takes effect immediately.`,
      quickReduceLabel: t`Quick reduce`,
      quickReduceSeats: (count: number) => `-${count}`,
      reduceAllSeats: t`Remove all extra seats`,
      reduceUsageSummary: (members: number, minimumExtra: number) =>
        t`${members} active members · minimum ${minimumExtra} extra seats`,
      reducePriceSummary: (extra: number, price: string) =>
        plural(extra, {
          one: `After reduction: # extra seat · ${price}/month`,
          other: `After reduction: # extra seats · ${price}/month`,
        }),
      reduceSeatsConfirm: (count: number) =>
        plural(count, {
          one: `Remove # seat`,
          other: `Remove # seats`,
        }),
      addSeatsCancel: t`Cancel`,
      addingSeats: t`Adding…`,
      addSeatSuccess: (count: number) =>
        plural(count, {
          one: "# extra seat added.",
          other: "# extra seats added.",
        }),
      addSeatError: t`Could not change seats.`,
      reduceSeatSuccess: (count: number) =>
        plural(count, {
          one: "# extra seat removed.",
          other: "# extra seats removed.",
        }),
      addSeatPaymentIssue: t`Complete payment in Stripe to add your seats.`,
      seatPaymentPending: t`Seats are being added. Complete the payment in Stripe when prompted.`,
    }),
    [t, trialPlanTitles],
  );
}
