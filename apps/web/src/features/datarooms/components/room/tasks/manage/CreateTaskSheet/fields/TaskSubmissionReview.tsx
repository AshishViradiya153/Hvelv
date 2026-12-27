"use client";

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useTransition,
} from "react";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { Textarea } from "@hvelv/ui/components/textarea";

import type { BoardItemRequestStatus } from "@/features/datarooms/schemas/board";
import {
  approveSupersedes,
  canFirmClose,
  canFirmReview,
  canFirmWaive,
  closeSupersedes,
  shouldStartReviewOnOpen,
} from "@/features/datarooms/schemas/requests";
import { useOrgIdentity } from "@/features/organization";
import {
  closeBoardRequest,
  reviewBoardSubmission,
  startBoardReview,
  waiveBoardItem,
  type BoardItemSubmissionSummary,
} from "@/lib/actions/board";

type Props = {
  organizationId: string;
  dataRoomId: string;
  taskId: string;
  requestStatus: BoardItemRequestStatus | null;
  submissions: BoardItemSubmissionSummary[];
  disabled?: boolean | undefined;
  onReviewed: (outcome: {
    requestStatus: BoardItemRequestStatus;
    submissions: BoardItemSubmissionSummary[];
  }) => void;
};

const SUBMISSION_STATUS_LABELS = {
  PENDING_REVIEW: msg`Pending review`,
  APPROVED: msg`Approved`,
  REJECTED: msg`Rejected`,
  SUPERSEDED: msg`Replaced`,
} as const satisfies Record<
  BoardItemSubmissionSummary["status"],
  MessageDescriptor
>;

function submissionStatusLabel(
  status: BoardItemSubmissionSummary["status"],
  translate: TrMsg,
): string {
  const descriptor = SUBMISSION_STATUS_LABELS[status];
  return translate(descriptor);
}

function identityLine(sub: BoardItemSubmissionSummary): string | null {
  const email = sub.viewerEmail?.trim() || null;
  const link = sub.linkName?.trim() || null;
  if (email && link) return `${email} · ${link}`;
  return email ?? link;
}

function supersedeOpenLocal(
  rows: BoardItemSubmissionSummary[],
  scope: "all" | { viewerId: string; linkId: string; exceptId: string },
): BoardItemSubmissionSummary[] {
  return rows.map((sub) => {
    if (!closeSupersedes(sub)) return sub;
    if (scope === "all") {
      return { ...sub, status: "SUPERSEDED" as const };
    }
    if (approveSupersedes(sub, scope)) {
      return { ...sub, status: "SUPERSEDED" as const };
    }
    return sub;
  });
}

/** Match getBoardItem: pending first, then newest. */
function sortSubmissions(
  rows: BoardItemSubmissionSummary[],
): BoardItemSubmissionSummary[] {
  return [...rows].sort((a, b) => {
    const ap = a.status === "PENDING_REVIEW" ? 0 : 1;
    const bp = b.status === "PENDING_REVIEW" ? 0 : 1;
    if (ap !== bp) return ap - bp;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function TaskSubmissionReview({
  organizationId,
  dataRoomId,
  taskId,
  requestStatus,
  submissions,
  disabled,
  onReviewed,
}: Props) {
  const { t, i18n } = useLingui();
  const translate: TrMsg = (descriptor) => i18n._(descriptor);
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();

  const { can } = useOrgIdentity();
  const canReviewPerm = can("admin");
  const pendingRows = submissions.filter((s) => s.status === "PENDING_REVIEW");
  // Server requires files:review for every review action; state-only
  // gates would offer buttons that deterministically fail.
  const canReviewItem = canReviewPerm && canFirmReview(requestStatus);
  const canClose = canReviewPerm && canFirmClose(requestStatus);
  const canWaive = canReviewPerm && canFirmWaive(requestStatus);
  const showReview = pendingRows.length > 0 && canReviewItem;
  const busy = disabled || pending;

  // Keyed by task: the sheet stays mounted across tasks, and a boolean
  // latch would auto-start review only for the first task ever opened.
  const startedReviewForRef = useRef<string | null>(null);
  const onReviewedEvent = useEffectEvent(
    (outcome: {
      requestStatus: BoardItemRequestStatus;
      submissions: BoardItemSubmissionSummary[];
    }) => onReviewed(outcome),
  );
  const getSubmissions = useEffectEvent(() => submissions);
  useEffect(() => {
    if (disabled || !canReviewPerm || startedReviewForRef.current === taskId)
      return;
    if (!shouldStartReviewOnOpen(requestStatus, pendingRows.length > 0)) {
      return;
    }
    startedReviewForRef.current = taskId;
    const capturedTaskId = taskId;
    startTransition(async () => {
      try {
        const result = await startBoardReview({
          itemId: capturedTaskId,
          dataRoomId,
          organizationId,
        });
        if (!result.success) {
          // Release the latch so a later open/effect can retry, and say so.
          if (startedReviewForRef.current === capturedTaskId) {
            startedReviewForRef.current = null;
          }
          toast.error(result.error || t`An error occurred`);
          return;
        }
        // Task switched mid-flight: this outcome belongs to the old task.
        if (startedReviewForRef.current !== capturedTaskId) return;
        onReviewedEvent({
          requestStatus: result.data.requestStatus,
          submissions: getSubmissions(),
        });
      } catch (error) {
        if (startedReviewForRef.current === capturedTaskId) {
          startedReviewForRef.current = null;
        }
        toast.error(
          error instanceof Error ? error.message : t`An error occurred`,
        );
      }
    });
  }, [
    disabled,
    canReviewPerm,
    requestStatus,
    pendingRows.length,
    taskId,
    dataRoomId,
    organizationId,
    t,
  ]);

  const runReview = (
    submission: BoardItemSubmissionSummary,
    decision: "approve" | "reject",
  ) => {
    if (decision === "reject" && !reason.trim()) {
      toast.error(t`Add a rejection reason`);
      return;
    }
    startTransition(async () => {
      try {
        const result = await reviewBoardSubmission({
          submissionId: submission.id,
          dataRoomId,
          organizationId,
          decision,
          reason: decision === "reject" ? reason.trim() : undefined,
        });
        const data = result.data;
        if (!result.success || !data) {
          toast.error(result.error || t`Review failed`);
          return;
        }

        let nextSubs = submissions.map((s) =>
          s.id === submission.id
            ? {
                ...s,
                status:
                  decision === "approve"
                    ? ("APPROVED" as const)
                    : ("REJECTED" as const),
                rejectionReason:
                  decision === "reject" ? reason.trim() : s.rejectionReason,
              }
            : s,
        );
        if (decision === "approve") {
          nextSubs = supersedeOpenLocal(nextSubs, {
            viewerId: submission.viewerId,
            linkId: submission.linkId,
            exceptId: submission.id,
          });
        }

        onReviewed({
          requestStatus: data.requestStatus,
          submissions: sortSubmissions(nextSubs),
        });
        setReason("");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t`Review failed`);
      }
    });
  };

  const runClose = () => {
    startTransition(async () => {
      try {
        const result = await closeBoardRequest({
          itemId: taskId,
          dataRoomId,
          organizationId,
        });
        const data = result.data;
        if (!result.success || !data) {
          toast.error(result.error || t`Close failed`);
          return;
        }
        onReviewed({
          requestStatus: data.requestStatus,
          submissions: sortSubmissions(supersedeOpenLocal(submissions, "all")),
        });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t`Close failed`);
      }
    });
  };

  const runWaive = () => {
    startTransition(async () => {
      try {
        const result = await waiveBoardItem({
          itemId: taskId,
          dataRoomId,
          organizationId,
        });
        const data = result.data;
        if (!result.success || !data) {
          toast.error(result.error || t`Waive failed`);
          return;
        }
        onReviewed({
          requestStatus: data.requestStatus,
          submissions: sortSubmissions(supersedeOpenLocal(submissions, "all")),
        });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t`Waive failed`);
      }
    });
  };

  return (
    <div className="space-y-2">
      {submissions.length === 0 ? null : (
        <div className="border-border overflow-hidden rounded-md border">
          <ul className="divide-border m-0 flex list-none flex-col divide-y p-0">
            {submissions.map((sub) => {
              const isPending = sub.status === "PENDING_REVIEW";
              const who = identityLine(sub);
              return (
                <li
                  key={sub.id}
                  className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    {who ? (
                      <p className="text-foreground truncate text-sm font-medium">
                        {who}
                      </p>
                    ) : null}
                    <p className="text-muted-foreground text-xs">
                      {sub.documentName ?? t`Untitled file`}
                      <span>
                        {" "}
                        · {submissionStatusLabel(sub.status, translate)}
                      </span>
                    </p>
                    {sub.rejectionReason ? (
                      <p className="text-destructive text-xs">
                        {sub.rejectionReason}
                      </p>
                    ) : null}
                  </div>
                  {isPending && canReviewItem ? (
                    <div className="flex shrink-0 flex-wrap gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 gap-1 text-xs [&_svg:not([class*='size-'])]:size-3.5!"
                        disabled={busy}
                        text={t`Approve`}
                        onClick={() => runReview(sub, "approve")}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        className="h-7 gap-1 text-xs [&_svg:not([class*='size-'])]:size-3.5!"
                        disabled={busy}
                        text={t`Reject`}
                        onClick={() => runReview(sub, "reject")}
                      />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {showReview ? (
        <div className="space-y-2">
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t`Rejection reason (required to reject)`}
            rows={2}
            disabled={busy}
          />
          <p className="text-muted-foreground text-xs">
            <Trans>
              Approve accepts this file. When nothing is left to review, the
              request completes. Close finishes early without waiting for
              remaining uploads. Waive cancels the request.
            </Trans>
          </p>
        </div>
      ) : canClose || canWaive ? (
        <p className="text-muted-foreground text-xs">
          <Trans>
            Close finishes the request. Waive cancels it without accepting
            files.
          </Trans>
        </p>
      ) : null}

      {canClose || canWaive ? (
        <div className="flex flex-wrap gap-1.5">
          {canClose ? (
            <Button
              type="button"
              size="sm"
              className="h-7 gap-1 text-xs [&_svg:not([class*='size-'])]:size-3.5!"
              disabled={busy}
              text={t`Close request`}
              onClick={runClose}
            />
          ) : null}
          {canWaive ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1 text-xs [&_svg:not([class*='size-'])]:size-3.5!"
              disabled={busy}
              text={t`Waive`}
              onClick={runWaive}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
