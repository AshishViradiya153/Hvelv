"use client";

import { Trans } from "@lingui/react/macro";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@hvelv/ui/components/dialog";

import { useViewerSession } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";
import { useQaAskEligibility } from "@/features/viewer/components/app/hooks/data/useQaAskEligibility";

import { AskQuestionForm } from "./AskQuestionForm";

interface AskQuestionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  dataRoomId: string;
  nodeId?: string | undefined;
  documentId?: string | undefined;
}

export function AskQuestionDialog({
  isOpen,
  onClose,
  onSuccess,
  dataRoomId,
  nodeId,
  documentId,
}: AskQuestionDialogProps) {
  const session = useViewerSession();
  const { blockedMessage } = useQaAskEligibility({
    viewerId: session.viewerId,
    viewId: session.viewId,
    linkId: session.linkId,
    isPreview: session.isPreview,
  });

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent size="medium">
        <DialogHeader>
          <DialogTitle>
            <Trans>Ask a Question</Trans>
          </DialogTitle>
          <DialogDescription>
            {blockedMessage ?? (
              <Trans>
                Your question will be sent to the data room owner and you will
                receive a reply via email.
              </Trans>
            )}
          </DialogDescription>
        </DialogHeader>
        <AskQuestionForm
          dataRoomId={dataRoomId}
          nodeId={nodeId}
          documentId={documentId}
          onClose={onClose}
          onSuccess={onSuccess}
        />
      </DialogContent>
    </Dialog>
  );
}
