"use client";

import { useCallback, useMemo } from "react";
import { useQueryState } from "nuqs";

import { viewerEmailsParser } from "@/features/content";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";

export type ViewerFilter = ReturnType<typeof useViewerFilter>;

export function useViewerFilter(
  paramKey: string = QUERY_KEYS.documentAnalytics.viewerEmails,
) {
  const [viewerEmails, setViewerEmails] = useQueryState(
    paramKey,
    viewerEmailsParser,
  );

  const selectedEmails = useMemo(
    () => viewerEmails?.filter(Boolean) ?? [],
    [viewerEmails],
  );

  const isActive = selectedEmails.length > 0;

  const setSelectedEmails = useCallback(
    (emails: string[]) => {
      void setViewerEmails(emails.length > 0 ? emails : null);
    },
    [setViewerEmails],
  );

  const clearViewerFilter = useCallback(() => {
    void setViewerEmails(null);
  }, [setViewerEmails]);

  const removeViewerEmail = useCallback(
    (email: string) => {
      const next = selectedEmails.filter((entry) => entry !== email);
      void setViewerEmails(next.length > 0 ? next : null);
    },
    [selectedEmails, setViewerEmails],
  );

  return {
    selectedEmails,
    isActive,
    setSelectedEmails,
    clearViewerFilter,
    removeViewerEmail,
  };
}
