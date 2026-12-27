"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { useDebounce } from "use-debounce";
import { z } from "zod";

import { useAnswerSubmission } from "../../hooks/useAnswerSubmission";
import { validateAnswerInput, type AnswerValues } from "../../qaValidation";

interface SendResponseProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  questionId: string;
  draftAnswerId?: string | undefined;
  draftAnswer?: string | undefined;
  isViewerQuestion: boolean;
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
}

export function useSendResponse({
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
}: SendResponseProps) {
  const { t } = useLingui();
  const isEditingDraft = !!draftAnswerId;
  const { isPending, submit } = useAnswerSubmission({
    questionId,
    dataRoomId,
    organizationId,
    organizationSlug,
    draftAnswerId,
    isViewerQuestion,
  });

  const sendResponseSchema = useMemo(
    () =>
      z.object({
        answer: z
          .string()
          .trim()
          .max(10000, t`Answer cannot exceed 10000 characters`),
      }),
    [t],
  );

  const form = useForm<AnswerValues>({
    resolver: zodResolver(sendResponseSchema),
    defaultValues: {
      answer: "",
    },
    reValidateMode: "onBlur",
  });

  const answerValue = form.watch("answer");
  const [debouncedAnswerValue] = useDebounce(answerValue, 150);
  const answerLength = debouncedAnswerValue.length || 0;
  const hasAnswerContent = answerValue.trim().length > 0;

  useEffect(() => {
    if (isOpen) {
      form.reset({ answer: draftAnswer || "" });
    }
  }, [isOpen, form, draftAnswer]);

  const handleSubmit = async (
    action: "draft" | "save" | "save_and_publish",
  ) => {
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

    if (action !== "draft") {
      const isValid = await form.trigger();
      if (!isValid) {
        toast.error(t`Please fix the errors before saving`, {
          description: t`Check the form fields for validation errors`,
        });
        return;
      }
    }

    const saved = await submit(action, answerToSubmit);
    if (saved) {
      form.reset();
      onSuccess?.();
      onClose();
    }
  };

  const handleClose = () => {
    if (!isPending) {
      form.reset();
      onClose();
    }
  };

  return {
    form,
    answerLength,
    hasAnswerContent,
    isPending,
    isEditingDraft,
    handleSubmit,
    handleClose,
  };
}
