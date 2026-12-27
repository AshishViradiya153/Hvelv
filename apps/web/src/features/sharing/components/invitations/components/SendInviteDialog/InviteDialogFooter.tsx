"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { CalendarClock, FilePen, Mail } from "@hvelv/ui/components/icons";

import type { SendMode } from "@/features/sharing/shared/invitations/shared.ts";
import type { WizardStep } from "@/features/sharing/shared/invitations/templates/inviteForm.ts";

interface InviteDialogFooterProps {
  step: WizardStep;
  isFormDisabled: boolean;
  isSubmitting: boolean;
  sendMode: SendMode;
  scheduledAt: string | undefined;
  scheduleIsTooFar: boolean;
  scheduleTooFarError: string;
  submitButtonText: string;
  onClose: (next: boolean) => void;
  onToMessageStep: () => void;
  onToReviewStep: () => void;
  onBackToRecipients: () => void;
  onBackToMessage: () => void;
}

export function InviteDialogFooter({
  step,
  isFormDisabled,
  isSubmitting,
  sendMode,
  scheduledAt,
  scheduleIsTooFar,
  scheduleTooFarError,
  submitButtonText,
  onClose,
  onToMessageStep,
  onToReviewStep,
  onBackToRecipients,
  onBackToMessage,
}: InviteDialogFooterProps) {
  const { t } = useLingui();

  return (
    <>
      {step === "recipients" && (
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => onClose(false)}
            text={t`Cancel`}
          />
          <Button
            type="button"
            disabled={isFormDisabled}
            onClick={() => void onToMessageStep()}
            text={t`Next`}
          />
        </>
      )}
      {step === "message" && (
        <>
          <Button
            type="button"
            variant="outline"
            disabled={isFormDisabled}
            onClick={onBackToRecipients}
            text={t`Back`}
          />
          <Button
            type="button"
            disabled={isFormDisabled}
            onClick={() => void onToReviewStep()}
            text={t`Review`}
          />
        </>
      )}
      {step === "review" && (
        <>
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting || isFormDisabled}
            onClick={onBackToMessage}
            text={t`Back`}
          />
          <Button
            type="submit"
            disabled={
              isFormDisabled ||
              isSubmitting ||
              (sendMode === "schedule" && !scheduledAt) ||
              scheduleIsTooFar
            }
            disabledTooltip={
              sendMode === "schedule" && scheduleIsTooFar
                ? scheduleTooFarError
                : sendMode === "schedule" && !scheduledAt
                  ? t`Pick a date and time`
                  : undefined
            }
            loading={isSubmitting}
            icon={
              sendMode === "schedule" ? (
                <CalendarClock className="h-4 w-4" />
              ) : sendMode === "draft" ? (
                <FilePen className="h-4 w-4" />
              ) : (
                <Mail className="h-4 w-4" />
              )
            }
            text={submitButtonText}
          />
        </>
      )}
      {step === "done" && (
        <Button type="button" onClick={() => onClose(false)} text={t`Done`} />
      )}
    </>
  );
}
