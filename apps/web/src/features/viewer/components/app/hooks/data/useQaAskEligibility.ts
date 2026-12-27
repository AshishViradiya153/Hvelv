"use client";

import { useLingui } from "@lingui/react/macro";

import { useViewerMessages } from "./useViewerMessages";

interface QaAskIdentity {
  viewerId?: string | null | undefined;
  viewId?: string | null | undefined;
  linkId?: string | undefined;
  isPreview?: boolean | undefined;
}

interface QaAskEligibility {
  canAsk: boolean;
  blockedMessage: string | null;
}

export function useQaAskEligibility({
  viewerId,
  viewId,
  linkId,
  isPreview = false,
}: QaAskIdentity): QaAskEligibility {
  const { t } = useLingui();
  const messages = useViewerMessages();

  const hasIdentity = !!viewerId && viewerId.trim().length > 0;
  const hasLink = !!linkId && linkId.trim().length > 0;
  const hasView = !!viewId && viewId.trim().length > 0;

  if (isPreview) {
    return {
      canAsk: false,
      blockedMessage: messages.previewModeReason,
    };
  }
  if (!hasIdentity) {
    return {
      canAsk: false,
      blockedMessage: t`Q&A needs a verified viewer - please verify your email on this link first.`,
    };
  }
  if (!hasLink) {
    return {
      canAsk: false,
      blockedMessage: t`This share link is missing - please refresh and try again.`,
    };
  }
  if (!hasView) {
    return {
      canAsk: false,
      blockedMessage: t`Please view the content first before asking a question.`,
    };
  }
  return { canAsk: true, blockedMessage: null };
}
