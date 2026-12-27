"use client";

import { useMemo } from "react";

import { viewerHomeUrl } from "@/features/viewer/components/app/chrome/nav/viewerHome";
import { buildRoomNavActions } from "@/features/viewer/components/app/chrome/nav/viewerNavbarActions";
import type { ViewerNavbarAction } from "@/features/viewer/components/app/chrome/nav/ViewNavbar";
import { useBrandedViewerLogo } from "@/features/viewer/components/app/hooks/../branding";
import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";

export interface ViewerNavbarOptions {
  linkId?: string | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  dataRoomId?: string | undefined;
  enableQA?: boolean | undefined;
  onAskQuestion?: (() => void) | undefined;
  includeAskQuestion?: boolean | undefined;
  isPreview?: boolean | undefined;
}

export function useViewerNavbar(options: ViewerNavbarOptions) {
  const {
    linkId,
    domain,
    domainKey,
    dataRoomId,
    enableQA = false,
    onAskQuestion,
    includeAskQuestion = true,
    isPreview = false,
  } = options;

  const messages = useViewerMessages();

  const homeUrl = useMemo(
    () => (linkId ? viewerHomeUrl(linkId, domain, domainKey, isPreview) : "#"),
    [linkId, domain, domainKey, isPreview],
  );

  const logo = useBrandedViewerLogo();

  const navigationActions = useMemo(
    (): ViewerNavbarAction[] =>
      buildRoomNavActions({
        dataRoomId,
        homeUrl,
        enableQA,
        onAskQuestion,
        includeAskQuestion,
        messages,
      }),
    [
      dataRoomId,
      homeUrl,
      enableQA,
      onAskQuestion,
      includeAskQuestion,
      messages,
    ],
  );

  return {
    messages,
    logo,
    navigationActions,
  };
}

export type ViewerNavbarState = ReturnType<typeof useViewerNavbar>;
