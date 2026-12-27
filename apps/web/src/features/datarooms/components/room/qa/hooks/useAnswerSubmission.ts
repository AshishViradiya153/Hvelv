"use client";

import { useCallback, useRef, useTransition } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { createAnswer, updateAnswer } from "@/lib/actions/room-qa";

import { invalidateQACache } from "../qaValidation";

export type AnswerAction = "draft" | "save" | "save_and_publish";

export function useAnswerSubmission({
  questionId,
  dataRoomId,
  organizationId,
  organizationSlug,
  draftAnswerId,
  isViewerQuestion,
}: {
  questionId: string;
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
  draftAnswerId?: string | undefined;
  isViewerQuestion: boolean;
}) {
  const { t } = useLingui();
  const [isPending, startTransition] = useTransition();
  // Per-intent key for createAnswer; rotated after a successful submit so
  // a genuinely new answer is a new intent, a lost-response retry replays.
  const idempotencyKeyRef = useRef(crypto.randomUUID());
  const isEditingDraft = !!draftAnswerId;

  const submit = useCallback(
    (action: AnswerAction, answer: string): Promise<boolean> =>
      new Promise((resolve) => {
        startTransition(async () => {
          try {
            let result;
            if (isEditingDraft && draftAnswerId) {
              if (action === "draft") {
                result = await updateAnswer({
                  answerId: draftAnswerId,
                  answer,
                  questionId,
                  dataRoomId,
                  organizationId,
                });
              } else if (action === "save") {
                result = await updateAnswer({
                  answerId: draftAnswerId,
                  answer,
                  status: "PUBLISHED",
                  questionId,
                  dataRoomId,
                  organizationId,
                });
              } else {
                result = await updateAnswer({
                  answerId: draftAnswerId,
                  answer,
                  status: "PUBLISHED",
                  publish: true,
                  questionId,
                  dataRoomId,
                  organizationId,
                });
              }
            } else {
              result = await createAnswer({
                answer,
                questionId,
                dataRoomId,
                organizationId,
                action,
                idempotencyKey: idempotencyKeyRef.current,
              });
              if (result.success) {
                idempotencyKeyRef.current = crypto.randomUUID();
              }
            }

            if (!result.success) {
              toast.error(
                isEditingDraft
                  ? t`Failed to update answer`
                  : t`Failed to create answer`,
                {
                  description: result.error || t`An error occurred`,
                },
              );
              resolve(false);
              return;
            }

            toast.success(
              action === "draft"
                ? t`Answer saved as draft`
                : action === "save"
                  ? isEditingDraft
                    ? t`Answer saved successfully`
                    : isViewerQuestion
                      ? t`Answer sent successfully`
                      : t`Answer saved successfully`
                  : isEditingDraft
                    ? t`Answer saved and published`
                    : isViewerQuestion
                      ? t`Answer sent and published`
                      : t`Answer saved and published`,
            );

            await invalidateQACache(organizationSlug, dataRoomId);
            resolve(true);
          } catch (error) {
            console.error(
              isEditingDraft
                ? "Error updating answer:"
                : "Error creating answer:",
              error,
            );
            toast.error(
              isEditingDraft
                ? t`Failed to update answer`
                : t`Failed to create answer`,
              {
                description:
                  error instanceof Error
                    ? error.message
                    : t`An unexpected error occurred`,
              },
            );
            resolve(false);
          }
        });
      }),
    [
      dataRoomId,
      draftAnswerId,
      isEditingDraft,
      isViewerQuestion,
      organizationId,
      organizationSlug,
      questionId,
      t,
    ],
  );

  return { isPending, submit };
}
