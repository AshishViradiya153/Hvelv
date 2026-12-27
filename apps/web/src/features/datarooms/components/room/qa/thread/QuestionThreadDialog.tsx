"use client";

import * as React from "react";
import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { useDebounce } from "use-debounce";
import { z } from "zod";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@hvelv/ui/components/form";
import { MessageSquare, Trash2 } from "@hvelv/ui/components/icons";
import { LinkifyText } from "@hvelv/ui/components/linkifyText";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { TextareaAutosize } from "@hvelv/ui/components/textareaAutosize";
import { cn } from "@hvelv/ui/lib/utils";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { useOptionalRoomReadOnly } from "@/features/datarooms/components/room/shell/ShellContext";
import { deleteAnswer } from "@/lib/actions/room-qa";

import { useAnswerSubmission } from "../hooks/useAnswerSubmission";
import {
  invalidateQACache,
  validateAnswerInput,
  type AnswerValues,
} from "../qaValidation";
import { useQuestionThread } from "./useQuestionThread";

interface QuestionThreadDialogProps {
  isOpen: boolean;
  onClose: () => void;
  questionId: string;
  dataRoomId: string;
  organizationSlug: string;
  organizationId: string;
  variant?: "dialog" | "embedded" | undefined;
  className?: string | undefined;
  onShowDraft?:
    | ((
        questionId: string,
        question: string,
        draftAnswerId: string,
        draftAnswer: string,
        isViewerQuestion?: boolean,
      ) => void)
    | undefined;
}

type ThreadQuestionData = NonNullable<
  ReturnType<typeof useQuestionThread>["question"]
>;

function ThreadQuestion({
  question,
  isLoading = false,
}: {
  question: ThreadQuestionData | undefined;
  isLoading?: boolean | undefined;
}) {
  const { t } = useLingui();

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        <MessageSquare className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0" />
        <div className="flex-1 space-y-1">
          <div className="flex items-center gap-2">
            {isLoading ? (
              <>
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-20" />
              </>
            ) : (
              <>
                <span className="text-foreground text-xs font-medium">
                  {question?.user?.name ||
                    question?.viewer?.email ||
                    t`Unknown`}
                </span>
                {question ? (
                  <FormattedDateTime
                    date={question.createdAt}
                    className="text-muted-foreground text-xs"
                  />
                ) : null}
              </>
            )}
          </div>
          <div className="max-h-32 overflow-y-auto text-xs *:wrap-break-word *:whitespace-normal">
            {isLoading ? (
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-4/6" />
              </div>
            ) : question ? (
              <LinkifyText>{question.question}</LinkifyText>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function ThreadAnswer({
  author,
  date,
  body,
  action,
  isLoading = false,
}: {
  author?: React.ReactNode | undefined;
  date?: React.ReactNode | undefined;
  body?: React.ReactNode | undefined;
  action?: React.ReactNode | undefined;
  isLoading?: boolean | undefined;
}) {
  return (
    <div className="border-foreground-muted bg-muted/30 group relative rounded-md border-l-2 py-2 pr-2 pl-3">
      <div className="mb-1 flex items-center gap-2">
        {isLoading ? (
          <>
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-16" />
          </>
        ) : (
          <>
            <span className="text-muted-foreground text-xs">{author}</span>
            {date}
          </>
        )}
      </div>
      <div className="text-muted-foreground max-h-32 overflow-y-auto pr-6 text-xs *:wrap-break-word *:whitespace-normal">
        {isLoading ? (
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ) : (
          body
        )}
      </div>
      {action}
    </div>
  );
}

export function QuestionThreadDialog({
  isOpen,
  onClose,
  questionId,
  dataRoomId,
  organizationSlug,
  organizationId,
  variant = "dialog",
  className,
  onShowDraft,
}: QuestionThreadDialogProps) {
  const { t } = useLingui();
  const readOnly = useOptionalRoomReadOnly();
  const answerSchema = useMemo(
    () =>
      z.object({
        answer: z
          .string()
          .trim()
          .max(10000, t`Answer cannot exceed 10000 characters`),
      }),
    [t],
  );

  const [isAnswerFormOpen, setIsAnswerFormOpen] = React.useState(false);
  const [deletingAnswerId, setDeletingAnswerId] = React.useState<string | null>(
    null,
  );

  const form = useForm<AnswerValues>({
    resolver: zodResolver(answerSchema),
    defaultValues: {
      answer: "",
    },
    reValidateMode: "onBlur",
  });

  const [editingDraftId, setEditingDraftId] = React.useState<string | null>(
    null,
  );

  const resetThreadForm = React.useCallback(() => {
    setIsAnswerFormOpen(false);
    setEditingDraftId(null);
    form.reset({ answer: "" });
  }, [form]);

  const {
    question,
    isLoading,
    error,
    publishedAnswers,
    draftAnswers,
    mostRecentDraft,
  } = useQuestionThread({
    questionId,
    dataRoomId,
    organizationSlug,
    variant,
    isOpen,
    onReset: resetThreadForm,
  });

  const answerValue = form.watch("answer");
  const [debouncedAnswerValue] = useDebounce(answerValue, 150);
  const answerLength = debouncedAnswerValue.length || 0;
  const hasAnswerContent = answerValue.trim().length > 0;

  const isViewerQuestion = Boolean(question?.viewer);
  const isEditingDraft = !!editingDraftId && !!mostRecentDraft;
  const { isPending, submit } = useAnswerSubmission({
    questionId,
    dataRoomId,
    organizationId,
    organizationSlug,
    draftAnswerId: isEditingDraft ? mostRecentDraft.id : undefined,
    isViewerQuestion,
  });

  const handleSubmit = async (
    action: "draft" | "save" | "save_and_publish",
  ) => {
    const isValid = await form.trigger();
    if (!isValid) {
      return;
    }

    const values = form.getValues();
    const answerToSubmit = values.answer || "";

    const validation = validateAnswerInput(answerToSubmit, action, t);
    if (!validation.isValid) {
      form.setError("answer", {
        message: validation.error || t`Answer is required`,
      });
      toast.error(t`Please provide an answer`, {
        description:
          action === "draft"
            ? t`Answer is required to save as draft`
            : t`Answer is required for saving or publishing`,
      });
      return;
    }

    // save_and_publish on an existing draft needs ANSWERED + a published answer; a
    // brand-new answer is set to ANSWERED server-side, so it skips this gate.
    if (action === "save_and_publish" && isEditingDraft && question) {
      const hasPublishedAnswer = publishedAnswers.length > 0;
      const isQuestionAnswered = question.status === "ANSWERED";

      if (!isQuestionAnswered || !hasPublishedAnswer) {
        setIsAnswerFormOpen(false);
        form.reset({ answer: "" });
        setEditingDraftId(null);

        if (onShowDraft) {
          if (variant === "dialog") onClose();
          onShowDraft(
            question.id,
            question.question,
            mostRecentDraft.id,
            mostRecentDraft.answer,
            isViewerQuestion,
          );
        } else {
          toast.error(t`Cannot publish question`, {
            description: t`Question status must be ANSWERED and have a published answer to publish as FAQ. Please publish the answer first using 'Send' or 'Save'.`,
          });
        }
        return;
      }
    }

    const saved = await submit(action, answerToSubmit);
    if (saved) {
      form.reset({ answer: "" });
      setIsAnswerFormOpen(false);
      setEditingDraftId(null);
    }
  };

  const handleDeleteAnswer = (answerId: string) => {
    if (!question) return;

    const publishedAnswerCount = publishedAnswers.length;
    const isQuestionPublished = question.isPublished;

    if (!isQuestionPublished) {
      toast.error(t`Cannot delete answer`, {
        description: t`Question must be published to delete answers`,
      });
      return;
    }

    if (publishedAnswerCount <= 1) {
      toast.error(t`Cannot delete answer`, {
        description: t`Cannot delete the last published answer from a published question`,
      });
      return;
    }

    const deletePromise = async () => {
      setDeletingAnswerId(answerId);
      try {
        const result = await deleteAnswer({
          answerId,
          questionId,
          dataRoomId,
          organizationId,
        });

        if (!result.success) {
          throw new Error(result.error || t`Failed to delete answer`);
        }

        await invalidateQACache(organizationSlug, dataRoomId);
      } finally {
        setDeletingAnswerId(null);
      }
    };

    toast.promise(deletePromise(), {
      loading: t`Deleting answer...`,
      success: t`Answer deleted successfully`,
      error: (error) =>
        error instanceof Error ? error.message : t`Failed to delete answer`,
    });
  };

  const threadBody = (
    <>
      {error ? (
        <div className="text-destructive py-8 text-center text-sm">
          {error instanceof Error ? error.message : t`Failed to load question`}
        </div>
      ) : !isLoading && !question ? (
        <div className="text-muted-foreground py-8 text-center text-sm">
          <Trans>Question not found</Trans>
        </div>
      ) : (
        <div className="space-y-4" aria-busy={isLoading || undefined}>
          <ThreadQuestion question={question} isLoading={isLoading} />

          {isLoading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <ThreadAnswer key={`answer-loading-${i}`} isLoading />
              ))}
            </div>
          ) : (
            publishedAnswers.length > 0 && (
              <div className="space-y-3">
                {publishedAnswers.map((answer) => {
                  const isQuestionPublished = question?.isPublished;
                  const canDelete =
                    isQuestionPublished && publishedAnswers.length > 1;
                  const isDeleting = deletingAnswerId === answer.id;

                  return (
                    <ThreadAnswer
                      key={answer.id}
                      author={
                        answer.user
                          ? answer.user.name || answer.user.email
                          : t`Deleted user`
                      }
                      date={
                        <FormattedDateTime
                          date={answer.createdAt}
                          className="text-muted-foreground text-xs"
                        />
                      }
                      body={<LinkifyText>{answer.answer}</LinkifyText>}
                      action={
                        canDelete && !readOnly ? (
                          <Button
                            type="button"
                            variant="ghost-destructive-subtle"
                            size="icon"
                            onClick={() => handleDeleteAnswer(answer.id)}
                            disabled={isPending || isDeleting}
                            className="absolute top-2 right-2 h-6 w-6 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
                            aria-label={t`Delete answer`}
                            icon={<Trash2 className="h-3.5 w-3.5" />}
                          />
                        ) : null
                      }
                    />
                  );
                })}
              </div>
            )
          )}

          {draftAnswers.length > 0 && !isAnswerFormOpen && (
            <div className="space-y-3">
              <div className="border-foreground-muted bg-muted/30 rounded-md border-l-2 py-2 pr-2 pl-3">
                <div className="mb-1 flex items-center gap-1.5">
                  <Badge
                    variant="outline"
                    size="xs"
                    className="h-4 px-1.5 text-xs"
                  >
                    <Trans>Draft</Trans>
                  </Badge>
                </div>
                {draftAnswers.map((answer) => (
                  <div
                    key={answer.id}
                    className="text-muted-foreground max-h-32 overflow-y-auto text-xs *:wrap-break-word *:whitespace-normal"
                  >
                    <LinkifyText>{answer.answer}</LinkifyText>
                  </div>
                ))}
                {onShowDraft && mostRecentDraft && !readOnly && (
                  <Button
                    variant="ghost"
                    className="mt-2 h-6 text-xs"
                    onClick={() => {
                      onShowDraft(
                        question?.id ?? "",
                        question?.question ?? "",
                        mostRecentDraft.id,
                        mostRecentDraft.answer,
                        isViewerQuestion,
                      );
                      if (variant === "dialog") onClose();
                    }}
                    text={t`Show Draft Response`}
                  />
                )}
              </div>
            </div>
          )}

          {!readOnly ? (
            !isAnswerFormOpen ? (
              <div className="pt-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setIsAnswerFormOpen(true);
                    if (mostRecentDraft) {
                      form.reset({ answer: mostRecentDraft.answer });
                      setEditingDraftId(mostRecentDraft.id);
                    } else {
                      form.reset({ answer: "" });
                      setEditingDraftId(null);
                    }
                  }}
                  disabled={isPending || isLoading}
                  text={
                    mostRecentDraft
                      ? t`Save Answer`
                      : isViewerQuestion
                        ? t`Send Answer`
                        : t`Save Answer`
                  }
                />
              </div>
            ) : (
              <Form {...form}>
                <form className="space-y-4">
                  <FormField
                    control={form.control}
                    name="answer"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <div
                            className={cn(
                              "space-y-2 transition-all duration-300 ease-in-out",
                              "animate-in fade-in slide-in-from-top-2",
                            )}
                          >
                            <TextareaAutosize
                              {...field}
                              placeholder={t`Write your answer...`}
                              minRows={4}
                              maxRows={15}
                              className="w-full resize-none text-sm"
                              disabled={isPending}
                            />
                            <div className="flex items-center justify-between">
                              <span className="text-muted-foreground text-xs">
                                {answerLength} / 10000 <Trans>characters</Trans>
                              </span>
                            </div>
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div
                    className={cn(
                      "flex flex-wrap items-center justify-end gap-2 transition-all duration-300 ease-in-out",
                      "animate-in fade-in slide-in-from-bottom-2",
                    )}
                  >
                    <Button
                      type="button"
                      variant="outline"
                      text={t`Cancel`}
                      onClick={() => {
                        setIsAnswerFormOpen(false);
                        setEditingDraftId(null);
                        form.reset({ answer: "" });
                      }}
                      disabled={isPending}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      text={t`Save as Draft`}
                      onClick={() => handleSubmit("draft")}
                      disabled={isPending || !hasAnswerContent}
                      loading={isPending}
                    />
                    <Button
                      type="button"
                      text={
                        editingDraftId && mostRecentDraft
                          ? t`Save`
                          : isViewerQuestion
                            ? t`Send`
                            : t`Save`
                      }
                      onClick={() => handleSubmit("save")}
                      disabled={isPending || !hasAnswerContent}
                      loading={isPending}
                    />
                    <Button
                      type="button"
                      text={
                        editingDraftId && mostRecentDraft
                          ? t`Save & Publish`
                          : isViewerQuestion
                            ? t`Send & Publish`
                            : t`Save & Publish`
                      }
                      onClick={() => handleSubmit("save_and_publish")}
                      disabled={isPending || !hasAnswerContent}
                      loading={isPending}
                    />
                  </div>
                </form>
              </Form>
            )
          ) : null}
        </div>
      )}
    </>
  );

  if (variant === "embedded") {
    if (!questionId) {
      return (
        <div
          className={cn(
            "bg-muted/20 text-muted-foreground flex flex-1 flex-col items-center justify-center gap-2 border-l p-8 text-center",
            className,
          )}
        >
          <MessageSquare className="text-muted-foreground/60 h-10 w-10 shrink-0" />
          <p className="text-sm font-medium">
            <Trans>No conversation selected</Trans>
          </p>
          <p className="max-w-xs text-xs">
            <Trans>
              Pick a question from the list on the left to read the thread and
              reply.
            </Trans>
          </p>
        </div>
      );
    }
    return (
      <div
        className={cn(
          "bg-background flex min-h-0 flex-1 flex-col border-l",
          className,
        )}
      >
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{threadBody}</div>
      </div>
    );
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent size="large" className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            <Trans>Question & Answers</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>View the question and all answers provided.</Trans>
          </DialogDescription>
        </DialogHeader>

        <DialogSection>{threadBody}</DialogSection>
      </DialogContent>
    </Dialog>
  );
}
