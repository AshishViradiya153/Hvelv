"use client";

import { useMemo } from "react";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";

import type { BillingInterval, PlanKey } from "@hvelv/stripe/catalog";

import {
  includedSeats,
  type PlanHighlight,
} from "@/features/billing/shared/plans/planUi.ts";

type PlanPoint = {
  label: string;
  tooltip: string;
  limits?: readonly PlanHighlight[] | undefined;
};

export function usePlanLabels() {
  const { t } = useLingui();

  return useMemo(() => {
    const planNames: Record<PlanKey, string> = {
      personal: t`Personal`,
      pro: t`Pro`,
      business: t`Business`,
      businessPlus: t`Business+`,
      advanced: t`Advanced`,
    };

    const planTaglines: Record<PlanKey, string> = {
      personal: t`Secure document sharing and links to get started.`,
      pro: t`Higher limits and stronger sharing controls.`,
      business: t`Secure datarooms with permissions, visitor logs, and protection.`,
      businessPlus: t`Scale with groups, collect files, and automation.`,
      advanced: t`Tasks, Q&A, invitations, and viewer-managed uploads for high-volume deals.`,
    };

    const planLabels: Record<PlanKey, string> = {
      personal: t`Personal plan`,
      pro: t`Pro plan`,
      business: t`Business plan`,
      businessPlus: t`Business+ plan`,
      advanced: t`Advanced plan`,
    };

    const trialPlanLabels: Record<PlanKey, string> = {
      personal: t`Trial Personal plan`,
      pro: t`Trial Pro plan`,
      business: t`Trial Business plan`,
      businessPlus: t`Trial Business+ plan`,
      advanced: t`Trial Advanced plan`,
    };

    const trialPlanTitles: Record<PlanKey, string> = {
      personal: t`Trial Personal Plan`,
      pro: t`Trial Pro Plan`,
      business: t`Trial Business Plan`,
      businessPlus: t`Trial Business+ Plan`,
      advanced: t`Trial Advanced Plan`,
    };

    const noPlanLabel = t`No plan`;

    return {
      planNames,
      planTaglines,
      planLabels,
      trialPlanLabels,
      trialPlanTitles,
      noPlanLabel,
    };
  }, [t]);
}

/** Every gated feature needs a bullet so the dialog can highlight what the viewer tried to unlock. */
const POINT_LIMITS = {
  documents: ["documents"],
  versions: ["versions"],
  uploadSize: ["uploadSize"],
  folders: ["folders"],
  tags: ["tags", "linkPresets"],
  documents2: ["documents"],
  versions2: ["versions"],
  uploadSize2: ["uploadSize"],
  folders2: ["folders", "tags", "linkPresets"],
  linkNotify: ["linkNotify", "emailAuthenticated", "documentSearch"],
  docLinkDomain: ["docLinkDomain", "linkSlug"],
  trashRecovery: ["trashRecovery"],
  viewerLocation: ["viewerLocation"],
  datarooms: ["datarooms"],
  versions3: ["versions"],
  documents3: ["documents"],
  uploadSize3: ["uploadSize"],
  linkSecure: ["linkSecure"],
  oneClickNda: ["oneClickNda"],
  linkRetarget: ["linkRetarget"],
  datarooms2: ["datarooms"],
  versions4: ["versions"],
  documents4: ["documents"],
  uploadSize4: ["uploadSize"],
  dataroomGroups: ["dataroomGroups"],
  webhooks: ["webhooks"],
  apiKeys: ["apiKeys"],
  roomLinkDomain: ["roomLinkDomain", "docLinkDomain"],
  indexFile: ["indexFile"],
  collect: ["collect"],
  screenFencing: ["screenFencing"],
  autoUnzip: ["autoUnzip"],
  documents5: ["documents"],
  uploadSize5: ["uploadSize"],
  tasks: ["tasks"],
  duplicateDataroom: ["duplicateDataroom"],
  qa: ["qa"],
  fullAuditLogs: ["fullAuditLogs"],
  emailInvites: ["emailInvites"],
  viewerManagedUploads: ["viewerManagedUploads"],
  personalSpace: ["personalSpace"],
  versionRestore: ["versionRestore"],
  mediaPlayerControls: [
    "pauseWhenMuted",
    "disableSpeedChange",
    "disableFastForward",
  ],
} as const satisfies Record<string, readonly PlanHighlight[]>;

export function usePlanMsgs() {
  const { i18n, t } = useLingui();
  const { planNames, planTaglines } = usePlanLabels();

  return useMemo(() => {
    const includedBySeats: Record<number, PlanPoint> = {
      1: {
        label: t`1 user included`,
        tooltip: t`Includes 1 team member in your workspace.`,
      },
      2: {
        label: t`2 users included`,
        tooltip: t`Includes 2 team members in your workspace.`,
      },
      3: {
        label: t`3 users included`,
        tooltip: t`Includes 3 team members in your workspace.`,
      },
      5: {
        label: t`5 users included`,
        tooltip: t`Includes 5 team members in your workspace.`,
      },
    };

    const includedUsersPoint = (planKey: PlanKey): PlanPoint => {
      const count = includedSeats(planKey);
      return (
        includedBySeats[count] ?? {
          label: i18n._(
            plural(count, {
              one: "# user included",
              other: "# users included",
            }),
          ),
          tooltip: i18n._(
            plural(count, {
              one: "Includes # team member in your workspace.",
              other: "Includes # team members in your workspace.",
            }),
          ),
        }
      );
    };

    const prevPlanIntro: Partial<Record<PlanKey, string>> = {
      pro: t`Everything in Personal, plus:`,
      business: t`Everything in Pro, plus:`,
      businessPlus: t`Everything in Business, plus:`,
      advanced: t`Everything in Business+, plus:`,
    };

    const planPoints: Record<PlanKey, PlanPoint[]> = {
      personal: [
        includedUsersPoint("personal"),
        {
          label: t`300 documents`,
          tooltip: t`Store up to 300 documents in your workspace.`,
          limits: POINT_LIMITS.documents,
        },
        {
          label: t`5 versions per file`,
          tooltip: t`Keep up to 5 versions of each document for history.`,
          limits: POINT_LIMITS.versions,
        },
        {
          label: t`2GB per upload`,
          tooltip: t`Upload individual files up to 2GB.`,
          limits: POINT_LIMITS.uploadSize,
        },
        {
          label: t`PDF, docs, slides & images`,
          tooltip: t`Upload PDFs, Word docs, slides, and common image formats.`,
        },
        {
          label: t`Bulk document upload`,
          tooltip: t`Upload multiple documents at once.`,
        },
        {
          label: t`50 folders`,
          tooltip: t`Organize files into up to 50 folders.`,
          limits: POINT_LIMITS.folders,
        },
        {
          label: t`25 tags and link presets`,
          tooltip: t`Create up to 25 tags and 25 share-link presets.`,
          limits: POINT_LIMITS.tags,
        },
        {
          label: t`Email, password protection & custom fields`,
          tooltip: t`Require viewer email, lock links with passwords, and collect custom fields.`,
        },
        {
          label: t`Passkey login`,
          tooltip: t`Sign in faster with Face ID, Touch ID, or your device PIN.`,
        },
        {
          label: t`Storage regions`,
          tooltip: t`Choose where your files are stored.`,
        },
        {
          label: t`25+ supported languages`,
          tooltip: t`Use the app in 25+ supported languages.`,
        },
        {
          label: t`Notion links`,
          tooltip: t`Share synced Notion pages with viewers.`,
        },
        {
          label: t`Unlimited visitors`,
          tooltip: t`No limit on how many people can open your links.`,
        },
        {
          label: t`Data retention: 1 year`,
          tooltip: t`Keep audit and activity history for 1 year.`,
        },
      ],
      pro: [
        includedUsersPoint("pro"),
        {
          label: t`1,000 documents`,
          tooltip: t`Store up to 1,000 documents in your workspace.`,
          limits: POINT_LIMITS.documents2,
        },
        {
          label: t`25 versions per file`,
          tooltip: t`Keep up to 25 versions of each document for history.`,
          limits: POINT_LIMITS.versions2,
        },
        {
          label: t`10GB per upload`,
          tooltip: t`Upload individual files up to 10GB.`,
          limits: POINT_LIMITS.uploadSize2,
        },
        {
          label: t`Spreadsheets, audio & video`,
          tooltip: t`Also upload Excel/CSV plus common audio and video formats.`,
        },
        {
          label: t`Unlimited folders, tags & link presets`,
          tooltip: t`No caps on folders, tags, or link presets. Folder drag-and-drop upload included.`,
          limits: POINT_LIMITS.folders2,
        },
        {
          label: t`Visit alerts, link expiry, meta tags & in-doc search`,
          tooltip: t`Get visit notifications, set link expiry, customize link previews, and let viewers search text inside shared documents.`,
          limits: POINT_LIMITS.linkNotify,
        },
        {
          label: t`Custom domain + link slugs`,
          tooltip: t`Share documents on your own domain with clean, memorable URL paths.`,
          limits: POINT_LIMITS.docLinkDomain,
        },
        {
          label: t`Trash recovery`,
          tooltip: t`Restore deleted items from trash instead of losing them forever.`,
          limits: POINT_LIMITS.trashRecovery,
        },
        {
          label: t`Viewer location & device info`,
          tooltip: t`See each visitor’s approximate location, device, browser, and OS.`,
          limits: POINT_LIMITS.viewerLocation,
        },
        {
          label: t`Video playback controls`,
          tooltip: t`Pause muted videos and disable speed changes or fast-forwarding for viewers.`,
          limits: POINT_LIMITS.mediaPlayerControls,
        },
        {
          label: t`Data retention: 2 years`,
          tooltip: t`Keep audit and activity history for 2 years.`,
        },
      ],
      business: [
        includedUsersPoint("business"),
        {
          label: t`50 datarooms included`,
          tooltip: t`Create up to 50 datarooms in your workspace.`,
          limits: POINT_LIMITS.datarooms,
        },
        {
          label: t`50 versions per file`,
          tooltip: t`Keep up to 50 versions of each document for history and restore.`,
          limits: POINT_LIMITS.versions3,
        },
        {
          label: t`Restore previous versions`,
          tooltip: t`Make an earlier version primary without deleting version history.`,
          limits: POINT_LIMITS.versionRestore,
        },
        {
          label: t`1,500 documents per dataroom`,
          tooltip: t`Each dataroom can hold up to 1,500 documents.`,
          limits: POINT_LIMITS.documents3,
        },
        {
          label: t`10GB per upload`,
          tooltip: t`Upload individual files up to 10GB.`,
          limits: POINT_LIMITS.uploadSize3,
        },
        {
          label: t`CAD, archives, maps & email files`,
          tooltip: t`Also upload CAD drawings, ZIP archives, map files (KML/KMZ), and Outlook email (.msg).`,
        },
        {
          label: t`Visitor audit logs`,
          tooltip: t`See who visited what and when across your datarooms.`,
        },
        {
          label: t`Screenshot protection, watermarks & allow/block lists`,
          tooltip: t`Discourage unauthorized sharing and control access with email allow and block lists.`,
          limits: POINT_LIMITS.linkSecure,
        },
        {
          label: t`Agreement acceptance`,
          tooltip: t`Require agreement acceptance before viewers can open shared content.`,
          limits: POINT_LIMITS.oneClickNda,
        },
        {
          label: t`Change link document`,
          tooltip: t`Point an existing link to a different document while keeping the same URL and settings.`,
          limits: POINT_LIMITS.linkRetarget,
        },
        {
          label: t`Granular permissions (auto + manual)`,
          tooltip: t`Control view and download access per file or folder, including auto-apply for new files.`,
        },
        {
          label: t`Data retention: 2 years`,
          tooltip: t`Keep audit and activity history for 2 years.`,
        },
      ],
      businessPlus: [
        includedUsersPoint("businessPlus"),
        {
          label: t`Unlimited datarooms`,
          tooltip: t`Create as many datarooms as your deals need.`,
          limits: POINT_LIMITS.datarooms2,
        },
        {
          label: t`Unlimited versions`,
          tooltip: t`Keep full version history for every document - no cap.`,
          limits: POINT_LIMITS.versions4,
        },
        {
          label: t`3,500 documents per dataroom`,
          tooltip: t`Each dataroom can hold up to 3,500 documents.`,
          limits: POINT_LIMITS.documents4,
        },
        {
          label: t`15GB per upload`,
          tooltip: t`Upload individual files up to 15GB.`,
          limits: POINT_LIMITS.uploadSize4,
        },
        {
          label: t`Dataroom groups`,
          tooltip: t`Organize viewers into groups and manage access together.`,
          limits: POINT_LIMITS.dataroomGroups,
        },
        {
          label: t`Webhooks`,
          tooltip: t`Automate workflows with real-time webhook events.`,
          limits: POINT_LIMITS.webhooks,
        },
        {
          label: t`API keys`,
          tooltip: t`Authenticate your own integrations against the REST API.`,
          limits: POINT_LIMITS.apiKeys,
        },
        {
          label: t`Custom domain for documents & datarooms`,
          tooltip: t`Share document and dataroom links on your own domain.`,
          limits: POINT_LIMITS.roomLinkDomain,
        },
        {
          label: t`Index file download`,
          tooltip: t`Let viewers download a dataroom index as Excel, CSV, or JSON.`,
          limits: POINT_LIMITS.indexFile,
        },
        {
          label: t`Collect files from anyone`,
          tooltip: t`Let visitors upload documents into your workspace via links and dataroom uploads.`,
          limits: POINT_LIMITS.collect,
        },
        {
          label: t`Private personal storage`,
          tooltip: t`Give each member a private workspace for drafts and personal documents, separate from the shared library.`,
          limits: POINT_LIMITS.personalSpace,
        },
        {
          label: t`Screen Fencing for PDFs & images`,
          tooltip: t`Cover documents with a veil that reveals only a full-width reading band at the cursor, so screenshots and recordings capture far less.`,
          limits: POINT_LIMITS.screenFencing,
        },
        {
          label: t`Data retention: 3 years`,
          tooltip: t`Keep audit and activity history for 3 years.`,
        },
      ],
      advanced: [
        includedUsersPoint("advanced"),
        {
          label: t`Private personal storage`,
          tooltip: t`Give each member a private workspace for drafts and personal documents, separate from the shared library.`,
          limits: POINT_LIMITS.personalSpace,
        },
        {
          label: t`4,500 documents per dataroom`,
          tooltip: t`Each dataroom can hold up to 4,500 documents.`,
          limits: POINT_LIMITS.documents5,
        },
        {
          label: t`25GB per upload`,
          tooltip: t`Upload individual files up to 25GB.`,
          limits: POINT_LIMITS.uploadSize5,
        },
        {
          label: t`Tasks`,
          tooltip: t`Assign and track tasks inside datarooms to coordinate due diligence work.`,
          limits: POINT_LIMITS.tasks,
        },
        {
          label: t`Smart duplicate dataroom`,
          tooltip: t`Copy an existing dataroom - including structure, documents, folders, and settings - to spin up similar rooms faster.`,
          limits: POINT_LIMITS.duplicateDataroom,
        },
        {
          label: t`Q&A`,
          tooltip: t`Let viewers ask questions and receive answers inside your datarooms.`,
          limits: POINT_LIMITS.qa,
        },
        {
          label: t`Full audit logs`,
          tooltip: t`Complete audit logging across dataroom activity for compliance and security.`,
          limits: POINT_LIMITS.fullAuditLogs,
        },
        {
          label: t`Email invitations & campaigns`,
          tooltip: t`Send link invitations by email, reuse templates, and schedule campaigns.`,
          limits: POINT_LIMITS.emailInvites,
        },
        {
          label: t`Viewer-managed uploads`,
          tooltip: t`Let viewers replace files, upload new versions, and delete content they submitted.`,
          limits: POINT_LIMITS.viewerManagedUploads,
        },
        {
          label: t`Unzip archives on upload`,
          tooltip: t`Upload a ZIP archive and expand it into your workspace in one step.`,
          limits: POINT_LIMITS.autoUnzip,
        },
        {
          label: t`Data retention: 5 years`,
          tooltip: t`Keep audit and activity history for 5 years.`,
        },
      ],
    };

    return {
      title: t`Choose the plan that fits your workflow`,
      planDialogDescription: t`Browse available plans and select one for your organization.`,
      updatePlanTitle: t`Update your plan`,
      updatePlanDialogDescription: t`Choose a different plan tier or switch between monthly and annual billing.`,
      monthly: t`Monthly`,
      yearly: t`Yearly`,
      perMonth: t`/month`,
      perYear: t`/year`,
      recommended: t`Recommended`,
      documentTiersToggleLabel: t`Personal or Pro`,
      businessTiersToggleLabel: t`Business+ or Advanced`,
      compareAllPlans: t`All plans`,
      suggestedPlans: t`Suggested plans`,
      comparePlan: t`Compare plan`,
      comparePlanTitle: t`Compare plans`,
      comparePlanDescription: t`See how Personal, Pro, Business, Business+, and Advanced compare across features and limits.`,
      resizeComparisonPanel: t`Resize comparison panel`,
      closeComparison: t`Close comparison`,
      comparisonFeatureColumn: t`Feature`,
      searchFeatures: t`Search features`,
      clearSearch: t`Clear search`,
      differencesOnly: t`Differences only`,
      expandAll: t`Expand all`,
      collapseAll: t`Collapse all`,
      noFeaturesFound: t`No features match your filters`,
      trialBadge: (days: number) => t`${days}-day free trial`,
      trialBadgeChoice: (shortDays: number, longDays: number) =>
        t`${shortDays} or ${longDays}-day free trial`,
      startFreeTrial: t`Start free trial`,
      trialCta: (days: number) => t`${days}-day trial`,
      cardCta: (days: number) => t`${days}-day with card`,
      choosePlan: t`Choose plan`,
      updatePlan: t`Update plan`,
      notEligible: t`Not eligible`,
      requiresPlan: (planName: string) => t`Requires ${planName} or higher`,
      confirmUpdateTitle: t`Confirm plan update`,
      lostFeaturesNote: (plan: string, features: string) =>
        t`Not included in ${plan}: ${features}.`,
      andMoreFeatures: (count: number) => t`and ${count} more`,
      confirmUpdateNeutralDescription: (
        planName: string,
        intervalLabel: string,
        currency: string,
      ) => t`You're switching to ${planName} (${intervalLabel}, ${currency}).`,
      confirmUpdateDeferredDescription: (
        planName: string,
        intervalLabel: string,
        currency: string,
      ) =>
        t`You're switching to ${planName} (${intervalLabel}, ${currency}) at the end of the current billing period. You won't be charged today.`,
      confirmUpdateDescription: (
        planName: string,
        intervalLabel: string,
        currency: string,
      ) =>
        t`You're switching to ${planName} (${intervalLabel}, ${currency}). A prorated billing adjustment will be applied immediately to your saved payment method. Your subscription will renew at the new rate.`,
      trialUpdateDescription: (
        planName: string,
        intervalLabel: string,
        currency: string,
      ) =>
        t`You're switching to ${planName} (${intervalLabel}, ${currency}). No charge during the trial  -  billing starts at the new rate when the trial ends.`,
      confirmUpdateAction: t`Confirm`,
      previewLoading: t`Calculating proration…`,
      newRateLabel: t`New rate`,
      previewDueToday: (amount: string) => t`Charge today: ${amount}`,
      previewDueExtras: (amount: string) =>
        t`Charge today: ${amount} (plan and extra users)`,
      previewNoDueToday: t`No charge due today. Any credit will apply to your next invoice.`,
      previewDeferred: t`No charge today. Your plan changes at the end of the current billing period.`,
      previewNoDueExtras: t`No charge due today. Any credit will apply to your next invoice (plan and extra users).`,
      previewTrialNoCharge: t`No charge during the trial. The new rate applies when billing starts.`,
      previewTrialNoChargeExtras: t`No charge during the trial. Extra users and the new rate apply when billing starts.`,
      previewExtrasLabel: t`Extra users`,
      previewExtrasLine: (count: number, rate: string) =>
        t`${count} extra users at ${rate} per user / month`,
      previewUsersLine: (total: number, included: number, extra: number) =>
        t`${total} users total (${included} included + ${extra} extra)`,
      previewUnavailable: t`Proration estimate unavailable.`,
      previewRetry: t`Retry`,
      currentPlan: t`Current plan`,
      getPlan: (planName: string) => t`Get ${planName}`,
      currentTrialPlan: t`Your trial plan`,
      processing: t`Processing…`,
      trialError: t`Could not start trial. Please try again.`,
      cardError: t`Could not add your card. Please try again.`,
      trialSuccessToast: (planName: string, trialDays: number) =>
        t`You're on a ${trialDays}-day ${planName} plan trial. Welcome to Hvelv!`,
      planNames,
      planTaglines,
      prevPlanIntro,
      planPoints,
      addonsTitle: t`Add-ons`,
      extraUserRate: (rate: string) => t`${rate}/user/mo`,
      extraUsersLabel: t`Extra users`,
      extraUsersTooltip: t`Add more users beyond what’s included in your plan. Billed per additional user.`,
      contactUs: t`Contact us`,
      privateS3Label: t`Private S3 storage`,
      privateS3Tooltip: t`Store new uploads in your own S3-compatible bucket. Flat fee, available on every plan.`,
      privateS3Rate: (rate: string, interval: BillingInterval) =>
        interval === "year" ? t`${rate}/yr` : t`${rate}/mo`,
    };
  }, [i18n, t, planNames, planTaglines]);
}
