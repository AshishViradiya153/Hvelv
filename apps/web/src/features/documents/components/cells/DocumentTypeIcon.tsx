"use client";

import { memo } from "react";
import { useLingui } from "@lingui/react/macro";

import {
  File,
  FILE_CATEGORY_ICON_MAP,
  Link2,
  NotionIcon,
} from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import {
  resolveDocumentIconCategory,
  type FileCategory,
} from "@/lib/constants/fileTypes";

export type DocumentType = FileCategory | "notion" | "link" | null | undefined;

interface DocumentTypeIconProps {
  value?: string | null | undefined;
  className?: string | undefined;
  size?: number | undefined;
}

function DocumentTypeIconComponent({
  value,
  className,
  size = 16,
}: DocumentTypeIconProps) {
  const { t } = useLingui();
  const trimmed = value?.trim() ?? "";
  const looksLikeMime = trimmed.includes("/");
  const category = resolveDocumentIconCategory(
    looksLikeMime ? null : trimmed || null,
    looksLikeMime ? trimmed : null,
  );
  const iconProps = {
    className: cn("shrink-0", className),
    size,
    "aria-label": category
      ? t`Document type: ${category}`
      : t`Unknown document type`,
  };

  if (category === "notion") {
    return <NotionIcon {...iconProps} />;
  }

  if (category === "link") {
    return <Link2 {...iconProps} />;
  }

  if (category) {
    const CategoryIcon = FILE_CATEGORY_ICON_MAP[category];
    if (CategoryIcon) {
      return <CategoryIcon {...iconProps} />;
    }
  }

  return <File {...iconProps} />;
}

export const DocumentTypeIcon = memo(DocumentTypeIconComponent);
DocumentTypeIcon.displayName = "DocumentTypeIcon";
