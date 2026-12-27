"use client";

import { Trans } from "@lingui/react/macro";

import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { Form } from "@hvelv/ui/components/form";
import { CheckCircle2, Mail } from "@hvelv/ui/components/icons";
import { useResizableInDialog } from "@hvelv/ui/hooks/useResizableInDialog";
import { cn } from "@hvelv/ui/lib/utils";

import type { Link } from "@/features/links";
import { toInviteContext } from "@/features/sharing/shared/invitations/shared.ts";
import type { InviteValues } from "@/features/sharing/shared/invitations/templates/inviteForm.ts";
import type { InviteTemplate } from "@/lib/types/inviteTemplate";

import { TemplatePreview } from "../TemplatePreview";
import { InviteDialogFooter } from "./InviteDialogFooter";
import { MessageStep } from "./MessageStep";
import { RecipientsStep } from "./RecipientsStep";
import { ReviewStep } from "./ReviewStep";
import { SharingLine } from "./SendInviteShared";
import { doneMessage, stepLabel } from "./sendInviteSharedUtils";
import { useInviteForm } from "./useInviteForm";

interface InviteDialogBodyProps {
  link: Link;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  initialFormValues: InviteValues;
  campaignFormValues?: InviteValues | undefined;
  isLoadingCampaign?: boolean | undefined;
  campaignLoadFailed?: boolean | undefined;
  initialSubject: string;
  contentLabel: string;
  templates: InviteTemplate[];
  editCampaignId?: string | null | undefined;
  duplicateFromCampaignId?: string | null | undefined;
  linkAllow?: string[] | undefined;
  onOpenChange: (open: boolean) => void;
  onBindCanClose: (getter: () => boolean) => void;
  onSuccess?: (() => void) | undefined;
}

export function InviteDialogBody({
  link,
  organizationId,
  organizationName,
  organizationSlug,
  initialFormValues,
  campaignFormValues,
  isLoadingCampaign = false,
  campaignLoadFailed = false,
  initialSubject,
  contentLabel,
  templates,
  editCampaignId = null,
  duplicateFromCampaignId = null,
  linkAllow,
  onOpenChange,
  onBindCanClose,
  onSuccess,
}: InviteDialogBodyProps) {
  const { panelGroupProps, handleProps, dialogContentProps } =
    useResizableInDialog();
  const inviteForm = useInviteForm({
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
  });
  const {
    form,
    step,
    setStep,
    result,
    recipientComposerRef,
    messageCharCount,
    messageOverLimit,
    sendMode,
    scheduledAt,
    distributionMode,
    previewSubject,
    previewMessage,
    isSubmitting,
    isEditing,
    isDuplicating,
    isFormDisabled,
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
  } = inviteForm;

  const previewLinkType = toInviteContext(link.linkType);
  const emailPreview = (
    <TemplatePreview
      subject={previewSubject}
      body={previewMessage}
      linkType={previewLinkType}
      orgName={organizationName}
    />
  );
  const isWideStep = step === "message" || step === "review";

  return (
    <DialogContent
      size={isWideStep ? "xxxlarge" : "large"}
      className={cn(
        "flex max-h-[min(92dvh,900px)] flex-col",
        isWideStep
          ? "w-[min(96vw,1120px)] max-w-none"
          : "w-full max-w-[min(96vw,42rem)]",
      )}
      {...dialogContentProps}
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5" />
              {isEditing ? (
                <Trans>Edit invitation</Trans>
              ) : isDuplicating ? (
                <Trans>Send again</Trans>
              ) : (
                <Trans>Send via email</Trans>
              )}
            </DialogTitle>
            <DialogDescription>{stepLabel(step)}</DialogDescription>
          </DialogHeader>

          <DialogSection className="space-y-4" aria-busy={isLoadingCampaign}>
            {campaignLoadFailed ? (
              <div className="bg-destructive/10 border-destructive/20 rounded-lg border p-3">
                <p className="text-destructive text-sm">
                  <Trans>This campaign could not be loaded.</Trans>
                </p>
              </div>
            ) : null}

            {step !== "done" ? (
              <div
                className={cn(
                  "space-y-2",
                  isFormDisabled && "pointer-events-none opacity-60",
                )}
              >
                <SharingLine contentName={contentLabel} />

                {step === "recipients" && (
                  <RecipientsStep
                    form={form}
                    isFormDisabled={isFormDisabled}
                    recipientComposerRef={recipientComposerRef}
                    organizationSlug={organizationSlug}
                    organizationId={organizationId}
                    linkId={link.id}
                    distributionMode={distributionMode}
                    restrictForced={previewLinkType !== "DOCUMENT"}
                    onCsvImport={handleCsvImport}
                  />
                )}

                {step === "message" && (
                  <MessageStep
                    form={form}
                    templates={templates}
                    isFormDisabled={isFormDisabled}
                    initialSubject={initialSubject}
                    organizationName={organizationName}
                    contentLabel={contentLabel}
                    messageCharCount={messageCharCount}
                    messageOverLimit={messageOverLimit}
                    onCharacterCountChange={(count, isOverLimit) => {
                      inviteForm.setMessageCharCount(count);
                      inviteForm.setMessageOverLimit(isOverLimit);
                    }}
                    emailPreview={emailPreview}
                    panelGroupProps={panelGroupProps}
                    handleProps={handleProps}
                  />
                )}

                {step === "review" && (
                  <ReviewStep
                    form={form}
                    values={values}
                    isFormDisabled={isFormDisabled}
                    isSubmitting={isSubmitting}
                    emailPreview={emailPreview}
                    panelGroupProps={panelGroupProps}
                    handleProps={handleProps}
                    scheduleMinDate={scheduleMinDate}
                    scheduleMaxDate={scheduleMaxDate}
                    scheduleTooFarError={scheduleTooFarError}
                  />
                )}
              </div>
            ) : null}

            {rootError ? (
              <div className="bg-destructive/10 border-destructive/20 rounded-lg border p-3">
                <p className="text-destructive text-sm">{rootError}</p>
              </div>
            ) : null}

            {step === "done" && result ? (
              <div className="flex flex-col items-center gap-3 py-4 text-center">
                <div className="bg-success/10 flex h-12 w-12 items-center justify-center rounded-full">
                  <CheckCircle2 className="text-success h-6 w-6" />
                </div>
                <p className="text-foreground text-sm font-medium">
                  {doneMessage(result)}
                </p>
              </div>
            ) : null}
          </DialogSection>

          <DialogFooter>
            <InviteDialogFooter
              step={step}
              isFormDisabled={isFormDisabled}
              isSubmitting={isSubmitting}
              sendMode={sendMode}
              scheduledAt={scheduledAt}
              scheduleIsTooFar={scheduleIsTooFar}
              scheduleTooFarError={scheduleTooFarError}
              submitButtonText={submitButtonText}
              onClose={handleClose}
              onToMessageStep={toMessageStep}
              onToReviewStep={toReviewStep}
              onBackToRecipients={() => setStep("recipients")}
              onBackToMessage={() => setStep("message")}
            />
          </DialogFooter>
        </form>
      </Form>
    </DialogContent>
  );
}
