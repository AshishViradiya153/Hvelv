"use client";

import { useMemo, useRef, useTransition, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { useDebounce } from "use-debounce";
import { z } from "zod";

import { Button } from "@hvelv/ui/components/button";
import { DialogFooter, DialogSection } from "@hvelv/ui/components/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { MessageSquarePlus } from "@hvelv/ui/components/icons";
import { TextareaAutosize } from "@hvelv/ui/components/textareaAutosize";

import { MAX_QUESTION_LENGTH } from "@/features/datarooms";
import { useViewerSession } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";
import { useQaAskEligibility } from "@/features/viewer/components/app/hooks/data/useQaAskEligibility";
import { createViewerQuestion } from "@/lib/actions/room-qa";

interface AskQuestionFormProps {
  dataRoomId: string;
  /** Room context for per-document/folder Q&A filters (optional). */
  nodeId?: string | undefined;
  documentId?: string | undefined;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  heading?: ReactNode | undefined;
  note?: ReactNode | undefined;
}

export function AskQuestionForm({
  dataRoomId,
  nodeId,
  documentId,
  onClose,
  onSuccess,
  heading,
  note,
}: AskQuestionFormProps) {
  const session = useViewerSession();
  const { viewerId, viewId, linkId, organizationId, isPreview } = session;
  const { t } = useLingui();
  const [isPending, startTransition] = useTransition();
  const idempotencyKeyRef = useRef(crypto.randomUUID());

  const askQuestionSchema = useMemo(
    () =>
      z.object({
        question: z
          .string()
          .trim()
          .min(1, t`Question is required`)
          .max(MAX_QUESTION_LENGTH, t`Question cannot exceed 2000 characters`),
      }),
    [t],
  );

  type QuestionValues = z.infer<typeof askQuestionSchema>;

  const form = useForm<QuestionValues>({
    resolver: zodResolver(askQuestionSchema),
    defaultValues: {
      question: "",
    },
    reValidateMode: "onBlur",
  });

  const questionValue = form.watch("question");
  const [debouncedQuestionValue] = useDebounce(questionValue, 150);
  const questionLength = debouncedQuestionValue.length || 0;

  // Standalone dialogs re-check the same hook — pure derivation, kept in sync by types.
  const { canAsk: eligibilityOk, blockedMessage } = useQaAskEligibility({
    viewerId,
    viewId,
    linkId,
    isPreview,
  });
  const canSubmit = eligibilityOk && Boolean(organizationId);

  const handleSubmit = (data: QuestionValues) => {
    startTransition(async () => {
      try {
        const trimmedViewerId = viewerId?.trim();
        const trimmedLinkId = linkId.trim();
        if (!canSubmit || !trimmedViewerId || !trimmedLinkId) {
          form.setError("question", {
            message:
              blockedMessage ?? t`You can't submit a question right now.`,
          });
          return;
        }

        const payload = {
          question: data.question,
          dataRoomId,
          nodeId,
          documentId,
          viewerId: trimmedViewerId,
          organizationId: organizationId as string,
          linkId: trimmedLinkId,
          idempotencyKey: idempotencyKeyRef.current,
        };

        const result = await createViewerQuestion(payload);

        if (!result.success) {
          form.setError("question", {
            message: result.error || t`Failed to submit question`,
          });
          return;
        }

        form.reset();
        idempotencyKeyRef.current = crypto.randomUUID();
        toast.success(t`Question submitted`, {
          description: t`Your question has been sent and will be answered soon via email.`,
        });
        onSuccess?.();
        onClose();
      } catch (error) {
        toast.error(t`Failed to submit question`, {
          description:
            error instanceof Error
              ? error.message
              : t`An unexpected error occurred`,
        });
      }
    });
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)}>
        <DialogSection>
          {heading ? (
            <h3 className="text-foreground mb-2 text-sm font-semibold">
              {heading}
            </h3>
          ) : null}
          {note ? (
            <p className="text-muted-foreground mb-2 text-xs">{note}</p>
          ) : null}
          <FormField
            control={form.control}
            name="question"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <FormLabel>
                    <Trans>Question</Trans>
                  </FormLabel>
                  <span className="text-muted-foreground text-xs">
                    {questionLength} / {MAX_QUESTION_LENGTH}
                  </span>
                </div>
                <FormControl>
                  <TextareaAutosize
                    placeholder={t`Enter your question...`}
                    minRows={3}
                    maxRows={10}
                    maxLength={MAX_QUESTION_LENGTH}
                    disabled={
                      form.formState.isSubmitting || isPending || !canSubmit
                    }
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </DialogSection>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            text={t`Cancel`}
            onClick={() => {
              form.reset();
              onClose();
            }}
            disabled={form.formState.isSubmitting || isPending}
          />
          <Button
            type="submit"
            disabled={
              form.formState.isSubmitting ||
              isPending ||
              !form.formState.isValid ||
              !canSubmit
            }
            loading={form.formState.isSubmitting || isPending}
            icon={<MessageSquarePlus className="h-4 w-4" />}
            text={t`Submit Question`}
          />
        </DialogFooter>
      </form>
    </Form>
  );
}
