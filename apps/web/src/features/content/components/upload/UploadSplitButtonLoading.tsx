"use client";

import { useLingui } from "@lingui/react/macro";

import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";

import { ActionSplitButton } from "@/components/common/ActionSplitButton";
import { lockIcon } from "@/features/billing";

import type { UploadSplitButtonProps } from "./UploadSplitButton";

export type UploadSplitButtonLoadingProps = Pick<
  UploadSplitButtonProps,
  | "variant"
  | "size"
  | "showText"
  | "showShortcut"
  | "showAutoUnzip"
  | "atCapacity"
>;

/** Disabled stand-in that mirrors UploadSplitButton's geometry until its chunk loads. */
export function UploadSplitButtonLoading({
  variant = "default",
  size = "sm",
  showText = true,
  showShortcut = true,
  showAutoUnzip = true,
  atCapacity = false,
}: UploadSplitButtonLoadingProps) {
  const { t } = useLingui();

  return (
    <ActionSplitButton
      variant={variant}
      size={size}
      disabled
      showMenu={showAutoUnzip}
      menuAriaLabel={t`More upload options`}
      menuContent={null}
      primary={{
        icon: lockIcon(atCapacity, <UploadGlyph />),
        text: showText && size !== "icon" ? t`Upload` : undefined,
        shortcut: showShortcut ? (
          <KbdGroup>
            <Kbd>U</Kbd>
          </KbdGroup>
        ) : undefined,
      }}
    />
  );
}

export function UploadGlyph() {
  const { t } = useLingui();
  return (
    <svg
      role="img"
      aria-label={t`Upload`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}
