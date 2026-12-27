"use client";

import { useLingui } from "@lingui/react/macro";

import { cn } from "@hvelv/ui/lib/utils";

import type { ViewerQuota } from "@/features/sharing";
import { formatFileSize } from "@/lib/utils/text/format";

export function ViewerUploadQuota({
  quota,
  className,
}: {
  quota: ViewerQuota;
  className?: string | undefined;
}) {
  const { t } = useLingui();
  const files = quota.files;
  const maxFiles = quota.maxFiles;
  const bytes = formatFileSize(quota.bytes);
  const maxBytes = formatFileSize(quota.maxBytes);
  return (
    <p className={cn("text-muted-foreground text-xs", className)}>
      {t`${files} of ${maxFiles} files · ${bytes} of ${maxBytes}`}
    </p>
  );
}
