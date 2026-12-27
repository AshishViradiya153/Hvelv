"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { LinkifyText } from "@hvelv/ui/components/linkifyText";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import { isInvalidCursorError } from "@/features/content";
import { usePublishedQA } from "@/features/datarooms";
import { useViewerSession } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";
import { useQaAskEligibility } from "@/features/viewer/components/app/hooks/data/useQaAskEligibility";

import { AskQuestionForm } from "./AskQuestionForm";
import { QaAnswers } from "./QaAnswers";

interface ViewQADialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  dataRoomId: string;
  enableQA?: boolean | undefined;
  nodeId?: string | undefined;
  documentId?: string | undefined;
}

export function ViewQADialog({
  isOpen,
  onClose,
  onSuccess,
  dataRoomId,
  enableQA = false,
  nodeId,
  documentId,
}: ViewQADialogProps) {
  const session = useViewerSession();
  const {
    viewerId,
    viewId,
    viewAssetToken: assetToken,
    previewToken,
    isPreview,
    linkId,
  } = session;
  const { t } = useLingui();
  const { blockedMessage } = useQaAskEligibility({
    viewerId,
    viewId,
    linkId,
    isPreview,
  });

  const {
    publishedQA,
    hasMore: hasMoreQuestions,
    isLoadingMore: isLoadingMoreQuestions,
    loadMore: loadMoreQuestions,
    isPending: isQAPending,
    error: qaError,
    refetch: refetchQA,
  } = usePublishedQA({
    dataroomId: dataRoomId,
    linkId,
    assetToken,
    previewToken,
    enabled: isOpen,
  });

  // Form resets via unmount; no explicit reset needed.
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent size="large" className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            <Trans>Q&A</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Browse frequently asked questions or ask a new question.
            </Trans>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-0">
          {isQAPending || publishedQA.length > 0 ? (
            <DialogSection>
              <h3 className="text-foreground mb-2 text-sm font-semibold">
                <Trans>Frequently Asked Questions</Trans>
              </h3>
              <div
                className="max-h-[400px] space-y-4 overflow-y-auto"
                aria-busy={isQAPending || undefined}
              >
                {qaError && !isQAPending ? (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-destructive">
                      <Trans>Could not load questions.</Trans>
                    </span>
                    <Button
                      type="button"
                      variant="link"
                      className="h-5 text-xs"
                      text={
                        isInvalidCursorError(qaError)
                          ? t`Restart`
                          : t`Try again`
                      }
                      onClick={() => void refetchQA()}
                    />
                  </div>
                ) : null}
                {isQAPending
                  ? [1, 2, 3].map((i) => (
                      <div key={`skeleton-qa-${i}`} className="space-y-3">
                        <div className="flex gap-2">
                          <Skeleton className="h-4 w-4 shrink-0" aria-hidden />
                          <Skeleton className="h-4 flex-1" aria-hidden />
                        </div>
                        <div className="border-foreground-muted bg-muted/30 rounded-md border-l-2 py-2 pr-2 pl-3">
                          <Skeleton className="h-12 w-full" aria-hidden />
                        </div>
                      </div>
                    ))
                  : publishedQA.map((qa, index) => (
                      <div key={qa.id} className="space-y-3">
                        <div className="flex gap-2">
                          <span className="text-muted-foreground shrink-0 text-xs">
                            {index + 1}.
                          </span>
                          <div className="max-h-32 overflow-y-auto text-xs *:wrap-break-word *:whitespace-normal">
                            <LinkifyText>{qa.question}</LinkifyText>
                          </div>
                        </div>
                        <QaAnswers dataroomId={dataRoomId} question={qa} />
                      </div>
                    ))}
                {!isQAPending && hasMoreQuestions ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={isLoadingMoreQuestions}
                    disabled={isLoadingMoreQuestions}
                    text={t`Load more questions`}
                    onClick={() => void loadMoreQuestions()}
                  />
                ) : null}
              </div>
            </DialogSection>
          ) : null}

          {!isQAPending && publishedQA.length > 0 && enableQA && (
            <div className="border-foreground-muted border-t" />
          )}

          {enableQA && (
            <AskQuestionForm
              dataRoomId={dataRoomId}
              nodeId={nodeId}
              documentId={documentId}
              heading={<Trans>Ask a Question</Trans>}
              note={blockedMessage ?? undefined}
              onClose={onClose}
              onSuccess={onSuccess}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
