"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  ChevronDown,
  ChevronUp,
  Gauge,
  Upload,
  X,
} from "@hvelv/ui/components/icons";

import { formatSpeed } from "@/lib/utils/text/format";

interface UploadProgressHeaderProps {
  isMinimized: boolean;
  onToggleMinimized: () => void;
  canDismissPanel: boolean;
  onClose: () => void;
  uploadSpeed: number | null;
  uploadingCount: number;
  uploadProgressLabel: string;
}

export function UploadProgressHeader({
  isMinimized,
  onToggleMinimized,
  canDismissPanel,
  onClose,
  uploadSpeed,
  uploadingCount,
  uploadProgressLabel,
}: UploadProgressHeaderProps) {
  const { t } = useLingui();

  return (
    <div className="border-b-border bg-muted/30 flex items-center justify-between border-b px-3 py-2">
      <div className="flex items-center gap-2">
        <div className="bg-primary/10 flex size-6 items-center justify-center rounded-md">
          <Upload className="text-primary size-3" />
        </div>
        <div>
          <h3 className="text-foreground text-xs font-semibold">
            {t`Upload Documents`}
          </h3>
          <p className="text-muted-foreground text-xs">{uploadProgressLabel}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {uploadSpeed != null && uploadingCount > 0 && (
          <span
            className="text-muted-foreground flex items-center gap-1 text-xs font-medium"
            title={t`Network speed`}
          >
            <Gauge className="size-3" />
            {formatSpeed(uploadSpeed)}
          </span>
        )}
        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleMinimized}
            className="h-6 w-6"
            aria-label={isMinimized ? t`Expand` : t`Minimize`}
            icon={
              isMinimized ? (
                <ChevronUp className="size-3" />
              ) : (
                <ChevronDown className="size-3" />
              )
            }
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              if (canDismissPanel) onClose();
            }}
            disabled={!canDismissPanel}
            aria-label={t`Close`}
            title={
              canDismissPanel
                ? t`Close`
                : t`Wait until uploads finish before closing`
            }
            className="h-6 w-6"
            icon={<X className="size-3" />}
          />
        </div>
      </div>
    </div>
  );
}
