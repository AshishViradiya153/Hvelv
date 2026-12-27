"use client";

import { useState } from "react";
import { Trans } from "@lingui/react/macro";

import { Spinner } from "@hvelv/ui/components/spinner";

import { ViewerErrorCard } from "@/features/viewer/components/app/chrome/shell/boot/ViewerErrorCard";
import {
  conversionReloadKey,
  useConversionPoll,
} from "@/features/viewer/components/app/hooks/data/useConversionPoll";
import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";
import type { ViewProcessingStatus } from "@/features/viewer/components/app/shared/viewTypes";

const MAX_CONVERSION_RELOADS = 3;

/** docs/slides uploads render from generated page images, so the viewer can
 *  land before those exist. pdf keeps its original-file fallback instead. */
export function ConvertingViewer({
  linkId,
  documentId,
  versionNumber,
  status,
}: {
  linkId: string;
  documentId: string;
  versionNumber?: number | undefined;
  status: ViewProcessingStatus;
}) {
  const messages = useViewerMessages();
  const [liveStatus, setLiveStatus] = useState(status);
  const syncKey = `${linkId}|${documentId}|${versionNumber ?? 0}|${status}`;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  if (prevSyncKey !== syncKey) {
    setPrevSyncKey(syncKey);
    setLiveStatus(status);
  }

  useConversionPoll({
    linkId,
    documentId,
    versionNumber,
    status,
    onUpdate: (next) => {
      if (next === "ready") {
        const key = conversionReloadKey({ linkId, documentId, versionNumber });
        const attempts = Number(window.sessionStorage.getItem(key) ?? 0);
        if (attempts >= MAX_CONVERSION_RELOADS) {
          setLiveStatus("FAILED");
          return;
        }
        window.sessionStorage.setItem(key, String(attempts + 1));
        window.location.reload();
      } else {
        setLiveStatus(next === "processing" ? "PROCESSING" : "FAILED");
      }
    },
  });

  if (liveStatus === "FAILED") {
    return (
      <ViewerErrorCard
        title={messages.conversionFailedTitle}
        description={messages.conversionFailedDescription}
      />
    );
  }

  return (
    <div
      aria-busy="true"
      aria-label={messages.preparingDocument}
      className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"
    >
      <Spinner className="text-muted-foreground size-6" />
      <p className="text-base font-medium text-inherit opacity-80">
        <Trans>Preparing document</Trans>
      </p>
      <p className="text-muted-foreground max-w-[420px] text-sm leading-relaxed">
        {messages.preparingDocDescription}
      </p>
    </div>
  );
}
