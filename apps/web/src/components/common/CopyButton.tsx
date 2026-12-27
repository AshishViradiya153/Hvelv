"use client";

import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button, type ButtonProps } from "@hvelv/ui/components/button";
import { Check, Copy } from "@hvelv/ui/components/icons";

import { useCopyText } from "@/hooks/ui/useCopyText";

function copyToggleIcon(copied: boolean, className = "h-3.5 w-3.5") {
  return copied ? (
    <Check className={className} />
  ) : (
    <Copy className={className} />
  );
}

type CopyState = Pick<ReturnType<typeof useCopyText>, "copied" | "copy">;

interface CopyButtonProps {
  text: string;
  copy?: CopyState | undefined;
  variant?: ButtonProps["variant"] | undefined;
  size?: ButtonProps["size"] | undefined;
  className?: string | undefined;
  copyLabel?: string | undefined;
  copiedLabel?: string | undefined;
  copyErrorMessage?: string | undefined;
  iconClassName?: string | undefined;
  disabled?: boolean | undefined;
}

export function CopyButton({
  text,
  copy: copyProp,
  variant = "outline",
  size,
  className,
  copyLabel,
  copiedLabel,
  copyErrorMessage,
  iconClassName = "h-4 w-4",
  disabled = false,
}: CopyButtonProps) {
  const { t } = useLingui();
  const internalCopy = useCopyText({
    onError: () => toast.error(copyErrorMessage ?? t`Failed to copy`),
  });
  const { copied, copy } = copyProp ?? internalCopy;

  const buttonVariant =
    copied && (variant === "default" || variant === "secondary")
      ? "outline"
      : variant;

  return (
    <Button
      type="button"
      variant={buttonVariant}
      size={size}
      className={className}
      icon={copyToggleIcon(copied, iconClassName)}
      text={copied ? (copiedLabel ?? t`Copied`) : (copyLabel ?? t`Copy`)}
      onClick={() => copy(text)}
      disabled={disabled}
    />
  );
}
