"use client";

import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";

import { isDownloadOnlyByFileProfile } from "@/lib/constants/fileTypes";

interface DownloadOnlyBadgeProps {
  downloadOnly: boolean;
  type: string | null;
  contentType: string | null;
  fileSize: number | null;
}

export function DownloadOnlyBadge({
  downloadOnly,
  type,
  contentType,
  fileSize,
}: DownloadOnlyBadgeProps) {
  const { t } = useLingui();

  if (!downloadOnly) {
    return null;
  }

  const isAutoDownloadOnly = isDownloadOnlyByFileProfile({
    type,
    contentType,
    fileSize,
  });
  const isLargeSpreadsheet =
    type === "sheet" && fileSize !== null && fileSize > 20 * 1024 * 1024;

  let tooltipMessage: string;
  if (isLargeSpreadsheet) {
    const fileSizeMB = (fileSize / (1024 * 1024)).toFixed(1);
    tooltipMessage = t`This document is download-only because it exceeds 20 MB (${fileSizeMB} MB). Large spreadsheets cannot be viewed in the browser.`;
  } else if (isAutoDownloadOnly) {
    tooltipMessage = t`This document type cannot be viewed in the browser and must be downloaded.`;
  } else {
    tooltipMessage = t`This document is set to download-only mode.`;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline" size="xs">
          {t`Download only`}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        <p>{tooltipMessage}</p>
      </TooltipContent>
    </Tooltip>
  );
}
