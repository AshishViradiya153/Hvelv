"use client";

import { useCallback, useMemo } from "react";
import { toast } from "sonner";

import { useOptionalViewerSession } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";

import { useViewerMessages } from "../useViewerMessages";

/** Owner viewing their own link: creates no view, so every action is unavailable; server stays authoritative. */
export function usePreviewMode(flag?: boolean) {
  const session = useOptionalViewerSession();
  const messages = useViewerMessages();

  const isPreview = flag ?? session?.isPreview ?? false;

  const block = useCallback(() => {
    if (!isPreview) return false;
    toast.error(messages.previewModeTitle, {
      description: messages.previewModeReason,
    });
    return true;
  }, [isPreview, messages.previewModeTitle, messages.previewModeReason]);

  return useMemo(
    () => ({
      isPreview,
      title: messages.previewModeTitle,
      reason: messages.previewModeReason,
      block,
    }),
    [isPreview, messages.previewModeTitle, messages.previewModeReason, block],
  );
}
