"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { Form } from "@hvelv/ui/components/form";
import { Label } from "@hvelv/ui/components/label";
import { LinkifyText } from "@hvelv/ui/components/linkifyText";

import { QaAnswerFormField } from "../../qa-shared/QaAnswerFormField";
import { useSendResponse } from "./useSendResponse";

interface SendResponseDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  questionId: string;
  question: string;
  draftAnswerId?: string | undefined;
  draftAnswer?: string | undefined;
  isViewerQuestion?: boolean | undefined;
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
}

export function SendResponseDialog({
  isOpen,
  onClose,
  onSuccess,
  questionId,
  question,
  draftAnswerId,
  draftAnswer,
  isViewerQuestion = true,
  dataRoomId,
  organizationId,
  organizationSlug,
}: SendResponseDialogProps) {
  const { t } = useLingui();

  const {
    form,
    answerLength,
    hasAnswerContent,
    isPending,
    isEditingDraft,
    handleSubmit,
    handleClose,
  } = useSendResponse({
    isOpen,
    onClose,
    onSuccess,
    questionId,
    draftAnswerId,
    draftAnswer,
    isViewerQuestion,
    dataRoomId,
    organizationId,
    organizationSlug,
  });

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent size="large">
        <DialogHeader>
          <DialogTitle>
            {isEditingDraft ? (
              <Trans>Edit Draft Response</Trans>
            ) : isViewerQuestion ? (
              <Trans>Send Response</Trans>
            ) : (
              <Trans>Save Response</Trans>
            )}
          </DialogTitle>
          <DialogDescription>
            {isEditingDraft ? (
              <Trans>
                Edit your draft response. You can save as draft, save, or save
                and publish.
              </Trans>
            ) : isViewerQuestion ? (
              <Trans>
                Respond to this question. You can save as draft, send, or send
                and publish.
              </Trans>
            ) : (
              <Trans>
                Respond to this question. You can save as draft, save, or save
                and publish.
              </Trans>
            )}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form className="space-y-4">
            <DialogSection className="space-y-4">
              <div className="grid gap-2">
                <Label>
                  <Trans>Question</Trans>
                </Label>
                <div className="bg-muted border-input max-h-32 overflow-y-auto rounded-md border px-3 py-2 text-sm">
                  <LinkifyText className="wrap-break-word">
                    {question}
                  </LinkifyText>
                </div>
              </div>
              <QaAnswerFormField
                control={form.control}
                answerLength={answerLength}
                minRows={3}
                placeholder={t`Enter your answer...`}
                isSubmitting={form.formState.isSubmitting || isPending}
              />
            </DialogSection>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                text={t`Cancel`}
                onClick={handleClose}
                disabled={form.formState.isSubmitting || isPending}
              />
              <Button
                type="button"
                variant="secondary"
                text={t`Save as Draft`}
                onClick={() => handleSubmit("draft")}
                disabled={
                  form.formState.isSubmitting || isPending || !hasAnswerContent
                }
                loading={form.formState.isSubmitting || isPending}
              />
              <Button
                type="button"
                text={
                  isEditingDraft
                    ? t`Save`
                    : isViewerQuestion
                      ? t`Send`
                      : t`Save`
                }
                onClick={() => handleSubmit("save")}
                disabled={
                  form.formState.isSubmitting || isPending || !hasAnswerContent
                }
                loading={form.formState.isSubmitting || isPending}
              />
              <Button
                type="button"
                text={
                  isEditingDraft
                    ? t`Save & Publish`
                    : isViewerQuestion
                      ? t`Send & Publish`
                      : t`Save & Publish`
                }
                onClick={() => handleSubmit("save_and_publish")}
                disabled={
                  form.formState.isSubmitting || isPending || !hasAnswerContent
                }
                loading={form.formState.isSubmitting || isPending}
              />
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
