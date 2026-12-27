"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { asLinkId, asOrganizationId } from "@hvelv/shared/lib/ids";
import type { RecipientComposerHandle } from "@hvelv/ui/components/recipientComposer";

import type { ActionOutcome } from "@/features/auth/server";
import type { Link } from "@/features/links";
import {
  MAX_SCHEDULE_LEAD_MS,
  MIN_SCHEDULE_LEAD_MS,
  restrictOnlyDefault,
} from "@/features/sharing/shared/invitations/shared.ts";
import {
  createSchema,
  inviteStepFields,
  toScheduleIso,
  type FormMessages,
  type InviteValues,
  type WizardStep,
} from "@/features/sharing/shared/invitations/templates/inviteForm.ts";
import {
  sendLinkInvitations,
  updateInviteCampaign,
} from "@/lib/actions/linkInvite";
import { invalidateLinkInvitations } from "@/lib/query/invalidation";
import { createActionKey } from "@/lib/query/mutations";
import { sanitizeRichTextHtml } from "@/lib/utils/sanitizeRichTextHtml";

import type { Success } from "./sendInviteSharedUtils";
import { useInviteCsvImport } from "./useInviteCsvImport";

interface InviteFormOptions {
  link: Link | null;
  organizationId: string;
  organizationSlug: string;
  initialFormValues: InviteValues;
  campaignFormValues?: InviteValues | undefined;
  isLoadingCampaign: boolean;
  campaignLoadFailed: boolean;
  editCampaignId: string | null;
  duplicateFromCampaignId: string | null;
  linkAllow: string[] | undefined;
  onOpenChange: (open: boolean) => void;
  onBindCanClose: (getter: () => boolean) => void;
  onSuccess?: (() => void) | undefined;
}

export function useInviteForm({
  link,
  organizationId,
  organizationSlug,
  initialFormValues,
  campaignFormValues,
  isLoadingCampaign,
  campaignLoadFailed,
  editCampaignId,
  duplicateFromCampaignId,
  linkAllow,
  onOpenChange,
  onBindCanClose,
  onSuccess,
}: InviteFormOptions) {
  const { t } = useLingui();
  const isEditing = Boolean(editCampaignId);
  const isDuplicating = Boolean(duplicateFromCampaignId && !editCampaignId);
  const campaignPrefillId = editCampaignId ?? duplicateFromCampaignId;
  const isFormDisabled = isLoadingCampaign || campaignLoadFailed;
  const formMessages = React.useMemo<FormMessages>(
    () => ({
      recipientsRequired: t`Add at least one recipient`,
      subjectRequired: t`Subject is required`,
      messageTooLong: t`Message is too long`,
      scheduleRequired: t`Pick a date and time`,
      scheduleInvalid: t`Pick a valid date and time`,
      scheduleTooSoon: t`Schedule at least 5 minutes in the future`,
      scheduleTooFar: t`Schedule within the next 14 days`,
    }),
    [t],
  );
  const schema = React.useMemo(
    () => createSchema(formMessages),
    [formMessages],
  );
  const [scheduleMinDate] = React.useState(
    () => new Date(Date.now() + MIN_SCHEDULE_LEAD_MS),
  );
  const [scheduleMaxDate] = React.useState(
    () => new Date(Date.now() + MAX_SCHEDULE_LEAD_MS),
  );
  const scheduleTooFarError = t`Schedule within the next 14 days`;

  const form = useForm<InviteValues>({
    resolver: zodResolver(schema),
    defaultValues: initialFormValues,
  });

  const campaignHydratedRef = React.useRef<string | null>(null);
  const allowSyncedRef = React.useRef(false);

  React.useEffect(() => {
    if (linkAllow === undefined || allowSyncedRef.current) return;
    if (campaignPrefillId || form.formState.isDirty) return;
    allowSyncedRef.current = true;
    form.setValue("restrictOnly", restrictOnlyDefault(linkAllow));
  }, [campaignPrefillId, form, linkAllow]);

  React.useEffect(() => {
    if (!campaignPrefillId || !campaignFormValues) return;
    if (campaignHydratedRef.current === campaignPrefillId) return;
    campaignHydratedRef.current = campaignPrefillId;
    // Sanitize stored HTML before handing it to the editor.
    form.reset({
      ...campaignFormValues,
      customMessage: sanitizeRichTextHtml(campaignFormValues.customMessage),
    });
  }, [campaignFormValues, campaignPrefillId, form]);

  const templateSeededRef = React.useRef(false);
  const defaultTemplateId = initialFormValues.templateId;

  React.useLayoutEffect(() => {
    if (isEditing || isDuplicating) return;

    if (templateSeededRef.current || !defaultTemplateId) return;
    templateSeededRef.current = true;
    if (form.formState.isDirty) return;
    form.reset(initialFormValues);
  }, [defaultTemplateId, form, initialFormValues, isDuplicating, isEditing]);

  const [step, setStep] = React.useState<WizardStep>("recipients");
  const [result, setResult] = React.useState<Success | null>(null);
  const recipientComposerRef = React.useRef<RecipientComposerHandle>(null);
  // One key per send intent: an ambiguous failure retries the same
  // campaign instead of dispatching a duplicate email round.
  const sendKeyRef = React.useRef<string | null>(null);
  const [messageCharCount, setMessageCharCount] = React.useState(0);
  const [messageOverLimit, setMessageOverLimit] = React.useState(false);

  const sendMode = useWatch({ control: form.control, name: "sendMode" });
  const scheduledAt = useWatch({ control: form.control, name: "scheduledAt" });
  const distributionMode = useWatch({
    control: form.control,
    name: "distributionMode",
  });
  const previewSubject = useWatch({ control: form.control, name: "subject" });
  const previewMessage = useWatch({
    control: form.control,
    name: "customMessage",
  });
  const isSubmitting = form.formState.isSubmitting;

  const scheduleIsTooFar = React.useMemo(() => {
    if (sendMode !== "schedule" || !scheduledAt) return false;
    const at = new Date(scheduledAt).getTime();
    return Number.isFinite(at) && at > scheduleMaxDate.getTime();
  }, [sendMode, scheduledAt, scheduleMaxDate]);

  const submitButtonText = React.useMemo(() => {
    if (isSubmitting) {
      if (sendMode === "draft") return t`Saving…`;
      if (sendMode === "schedule") return t`Scheduling…`;
      return t`Sending…`;
    }
    if (sendMode === "draft") return t`Save draft`;
    if (sendMode === "schedule") return t`Schedule send`;
    return t`Send invitations`;
  }, [isSubmitting, sendMode, t]);

  React.useLayoutEffect(() => {
    onBindCanClose(() => !isSubmitting);
  }, [onBindCanClose, isSubmitting]);

  const handleClose = (next: boolean) => {
    if (!next && isSubmitting) return;
    onOpenChange(next);
  };

  const handleCsvImport = useInviteCsvImport(form);

  const toMessageStep = async () => {
    const emails =
      recipientComposerRef.current?.commitPending() ??
      form.getValues("recipientEmails");
    form.setValue("recipientEmails", emails, { shouldValidate: true });

    const valid = await form.trigger([...inviteStepFields.recipients]);
    if (!valid) return;
    setStep("message");
  };

  const toReviewStep = async () => {
    if (messageOverLimit) {
      toast.error(formMessages.messageTooLong);
      return;
    }
    const valid = await form.trigger([...inviteStepFields.message]);
    if (!valid) return;
    setStep("review");
  };

  const onSubmit = async (values: InviteValues) => {
    if (!link) return;

    form.clearErrors("root");

    const scheduledAtIso = toScheduleIso(values);
    const payload = {
      linkId: asLinkId(link.id),
      organizationId: asOrganizationId(organizationId),
      recipientEmails: values.recipientEmails,
      subject: values.subject,
      customMessage: values.customMessage || null,
      templateId: values.templateId,
      distributionMode: values.distributionMode,
      restrictOnly: values.restrictOnly,
      sendCopyToSender: values.sendCopyToSender,
      sendMode: values.sendMode,
      scheduledAt: scheduledAtIso,
      ...(!isEditing
        ? { idempotencyKey: (sendKeyRef.current ??= createActionKey()) }
        : {}),
    };

    let result: ActionOutcome<{
      recipientCount: number;
      outcome: "sent" | "draft" | "scheduled";
      scheduledAt: string | null;
    }>;
    try {
      result =
        isEditing && editCampaignId
          ? await updateInviteCampaign({
              ...payload,
              campaignId: editCampaignId,
            })
          : await sendLinkInvitations(payload);
    } catch (error) {
      form.setError("root", {
        message: error instanceof Error ? error.message : t`Send failed`,
      });
      setStep("review");
      return;
    }

    if (!result.success) {
      if (
        result.code === "idempotency_key_reuse" ||
        result.code === "idempotency_key_conflict"
      ) {
        sendKeyRef.current = createActionKey();
      }
      form.setError("root", {
        message:
          result.code === "schedule_too_soon"
            ? t`Schedule at least 5 minutes in the future`
            : result.code === "schedule_too_far"
              ? t`Schedule within the next 14 days`
              : result.code === "schedule_missing"
                ? t`Scheduled send requires a date and time`
                : result.error,
      });
      setStep("review");
      return;
    }
    sendKeyRef.current = null;

    const { recipientCount, outcome, scheduledAt } = result.data;
    setResult({
      recipientCount,
      outcome,
      scheduledAtIso: scheduledAt,
    });
    setStep("done");

    void invalidateLinkInvitations(organizationSlug, link.id);
    onSuccess?.();
  };

  const values = useWatch({ control: form.control }) as InviteValues;
  const rootError = form.formState.errors.root?.message;

  return {
    form,
    step,
    setStep,
    result,
    recipientComposerRef,
    messageCharCount,
    setMessageCharCount,
    messageOverLimit,
    setMessageOverLimit,
    sendMode,
    scheduledAt,
    distributionMode,
    previewSubject,
    previewMessage,
    isSubmitting,
    isEditing,
    isDuplicating,
    isFormDisabled,
    formMessages,
    scheduleMinDate,
    scheduleMaxDate,
    scheduleTooFarError,
    scheduleIsTooFar,
    submitButtonText,
    handleCsvImport,
    toMessageStep,
    toReviewStep,
    onSubmit,
    values,
    rootError,
    handleClose,
  };
}
