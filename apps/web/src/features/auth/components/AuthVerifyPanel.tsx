"use client";

import type { ReactNode } from "react";

import { Button } from "@hvelv/ui/components/button";
import { Separator } from "@hvelv/ui/components/separator";

interface AuthVerifyPanelProps {
  title: ReactNode;
  hasToken: boolean;
  isLoading?: boolean | undefined;
  onConfirm?: (() => void) | undefined;
  confirmText?: string | undefined;
  invalidMessage: ReactNode;
  description?: ReactNode | undefined;
  invalidFooter?: ReactNode | undefined;
  validFooter?: ReactNode | undefined;
}

export function AuthVerifyPanel({
  title,
  hasToken,
  isLoading = false,
  onConfirm,
  confirmText,
  invalidMessage,
  description,
  invalidFooter,
  validFooter,
}: AuthVerifyPanelProps) {
  return (
    <div className="flex w-full flex-col gap-10 text-center">
      <header className="flex flex-col gap-4">
        <h1 className="text-xl font-semibold">{title}</h1>
        {hasToken ? (
          description ? (
            <p className="text-muted-foreground text-sm leading-relaxed">
              {description}
            </p>
          ) : null
        ) : isLoading ? null : (
          <p className="text-destructive text-sm leading-relaxed font-medium">
            {invalidMessage}
          </p>
        )}
      </header>

      {hasToken && onConfirm ? (
        <div className="flex w-full flex-col items-stretch gap-4">
          <Button
            type="button"
            className="w-full cursor-pointer rounded-md"
            disabled={isLoading}
            size="xl"
            variant="default"
            loading={isLoading}
            onClick={onConfirm}
            text={confirmText ?? ""}
          />
          {validFooter ? (
            <p className="text-muted-foreground text-xs">{validFooter}</p>
          ) : null}
        </div>
      ) : null}

      {!hasToken && !isLoading && invalidFooter ? (
        <div className="flex flex-col items-center gap-4">
          <Separator className="w-full" />
          {invalidFooter}
        </div>
      ) : null}
    </div>
  );
}
