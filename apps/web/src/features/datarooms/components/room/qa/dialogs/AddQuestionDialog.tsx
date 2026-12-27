"use client";

import { useMemo, useRef } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { useDebounce } from "use-debounce";
import { z } from "zod";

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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { TextareaAutosize } from "@hvelv/ui/components/textareaAutosize";
import { cn } from "@hvelv/ui/lib/utils";

import { createQAWithAnswer } from "@/lib/actions/room-qa";
import { crudMutationOptions, mutationKeys } from "@/lib/query/mutations";

import { QaAnswerFormField } from "../qa-shared/QaAnswerFormField";
import { invalidateQACache, MAX_QUESTION_LENGTH } from "../qaValidation";

type QuestionValues = {
  question: string;
  answer: string;
  nodeId?: string | undefined;
};

export interface QaDocumentOption {
  nodeId: string;
  documentId?: string | null | undefined;
  label: string;
}

interface AddQuestionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
  /** Optional room items for per-document/folder Q&A context. */
  documentOptions?: QaDocumentOption[] | undefined;
}

export function AddQuestionDialog({
  isOpen,
  onClose,
  onSuccess,
  dataRoomId,
  organizationId,
  organizationSlug,
  documentOptions,
}: AddQuestionDialogProps) {
  const { t } = useLingui();
  // Per-intent key: retries replay via action middleware dedupe instead of
  // inserting a second Q&A. Rotated after each successful create.
  const idempotencyKeyRef = useRef(crypto.randomUUID());
  const createMutation = useMutation(
    crudMutationOptions({
      mutationKey: mutationKeys.qa(organizationSlug, dataRoomId, "create"),
      mutationFn: async ({
        data,
        action,
      }: {
        data: QuestionValues;
        action: "draft" | "save" | "save_and_publish";
      }) => {
        const selectedOption = documentOptions?.find(
          (option) => option.nodeId === data.nodeId,
        );
        const result = await createQAWithAnswer({
          question: data.question,
          answer: data.answer,
          dataRoomId,
          organizationId,
          action,
          nodeId: selectedOption?.nodeId,
          documentId: selectedOption?.documentId ?? undefined,
          idempotencyKey: idempotencyKeyRef.current,
        });
        if (!result.success) {
          throw new Error(result.error || t`An error occurred`);
        }
        idempotencyKeyRef.current = crypto.randomUUID();
        return result;
      },
      invalidate: () => invalidateQACache(organizationSlug, dataRoomId),
    }),
  );
  const isPending = createMutation.isPending;

  const addQuestionSchema = useMemo(
    () =>
      z.object({
        question: z
          .string()
          .trim()
          .min(1, t`Question is required`)
          .max(MAX_QUESTION_LENGTH, t`Question cannot exceed 2000 characters`),
        answer: z
          .string()
          .trim()
          .min(1, t`Answer is required`)
          .max(10000, t`Answer cannot exceed 10000 characters`),
        nodeId: z.string().optional(),
      }),
    [t],
  );

  const form = useForm<QuestionValues>({
    resolver: zodResolver(addQuestionSchema),
    defaultValues: {
      question: "",
      answer: "",
    },
    reValidateMode: "onBlur",
  });

  const questionValue = form.watch("question");
  const answerValue = form.watch("answer");
  const [debouncedQuestionValue] = useDebounce(questionValue, 150);
  const [debouncedAnswerValue] = useDebounce(answerValue, 150);
  const questionLength = debouncedQuestionValue.length || 0;
  const answerLength = debouncedAnswerValue.length || 0;
  const hasQuestionContent = questionValue.trim().length > 0;
  const hasAnswerContent = answerValue.trim().length > 0;
  const hasAnyContent = hasQuestionContent || hasAnswerContent;

  const handleSubmit = async (
    action: "draft" | "save" | "save_and_publish",
  ) => {
    const data = form.getValues();

    // Drafts need only one of question/answer; save/publish validate the whole form.
    if (action === "draft") {
      const hasQuestion = data.question.trim().length > 0;
      const hasAnswer = data.answer.trim().length > 0;
      if (!hasQuestion && !hasAnswer) {
        toast.error(t`Please provide a question or answer`, {
          description: t`At least one field is required to save as draft`,
        });
        return;
      }
    }

    if (action !== "draft") {
      const isValid = await form.trigger();
      if (!isValid) {
        toast.error(t`Please fix the errors before saving`, {
          description: t`Check the form fields for validation errors`,
        });
        return;
      }
    }
    try {
      await createMutation.mutateAsync({ data, action });
      toast.success(
        action === "draft"
          ? t`Q&A saved as draft`
          : action === "save"
            ? t`Q&A saved successfully`
            : t`Q&A saved and published`,
      );

      form.reset();
      onSuccess?.();
      onClose();
    } catch (error) {
      console.error("Error creating Q&A:", error);
      toast.error(t`Failed to create Q&A`, {
        description:
          error instanceof Error
            ? error.message
            : t`An unexpected error occurred`,
      });
    }
  };

  const handleClose = () => {
    if (!isPending) {
      form.reset();
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent size="large">
        <DialogHeader>
          <DialogTitle>
            <Trans>Add Question & Answer</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Create a new question and answer. You can save as draft, save, or
              save and publish.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form className="space-y-4">
            <DialogSection className="space-y-4">
              <FormField
                control={form.control}
                name="question"
                render={({ field }) => (
                  <FormItem>
                    <div className="flex items-center justify-between">
                      <FormLabel>
                        <Trans>Question</Trans>
                      </FormLabel>
                      <span
                        className={cn(
                          "text-xs",
                          questionLength > MAX_QUESTION_LENGTH
                            ? "text-destructive"
                            : "text-muted-foreground",
                        )}
                      >
                        {questionLength} / {MAX_QUESTION_LENGTH}
                      </span>
                    </div>
                    <FormControl>
                      <TextareaAutosize
                        placeholder={t`Enter your question...`}
                        minRows={3}
                        maxRows={10}
                        maxLength={MAX_QUESTION_LENGTH}
                        disabled={form.formState.isSubmitting || isPending}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {documentOptions && documentOptions.length > 0 ? (
                <FormField
                  control={form.control}
                  name="nodeId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        <Trans>Related document or folder (optional)</Trans>
                      </FormLabel>
                      <FormControl>
                        <select
                          className="border-input bg-background w-full rounded-md border px-2 py-1.5 text-sm"
                          disabled={form.formState.isSubmitting || isPending}
                          {...field}
                        >
                          <option value="">{t`None (whole room)`}</option>
                          {documentOptions.map((option) => (
                            <option key={option.nodeId} value={option.nodeId}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : null}
              <QaAnswerFormField
                control={form.control}
                answerLength={answerLength}
                minRows={4}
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
                  form.formState.isSubmitting || isPending || !hasAnyContent
                }
                loading={form.formState.isSubmitting || isPending}
              />
              <Button
                type="button"
                text={t`Save`}
                onClick={() => handleSubmit("save")}
                disabled={
                  form.formState.isSubmitting ||
                  isPending ||
                  !form.formState.isValid
                }
                loading={form.formState.isSubmitting || isPending}
              />
              <Button
                type="button"
                text={t`Save & Publish`}
                onClick={() => handleSubmit("save_and_publish")}
                disabled={
                  form.formState.isSubmitting ||
                  isPending ||
                  !form.formState.isValid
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
