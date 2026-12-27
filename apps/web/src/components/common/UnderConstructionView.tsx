"use client";

import { Trans } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { TextArea } from "@hvelv/ui/components/icons/texture";

import { PoweredByBadge } from "@/features/viewer/components/app/view-auth/PoweredByBadge";

interface UnderConstructionViewProps {
  title: string;
  message: string;
  buttonText?: string | undefined;
  buttonHref?: string | undefined;
  onButtonClick?: (() => void) | undefined;
  backgroundColor?: string | undefined;
}

export function UnderConstructionView({
  title,
  message,
  buttonText,
  buttonHref,
  onButtonClick,
  backgroundColor = "#0a0a0a",
}: UnderConstructionViewProps) {
  const resolvedButtonText = buttonText ?? <Trans>Create account</Trans>;

  const handleButtonClick = () => {
    if (onButtonClick) {
      onButtonClick();
    } else if (buttonHref) {
      window.location.href = buttonHref;
    }
  };

  return (
    <div
      className="relative flex min-h-screen flex-col p-4"
      style={{ background: backgroundColor }}
    >
      <div className="relative z-10 flex justify-end p-4">
        {(buttonHref || onButtonClick) && (
          <Button
            variant="outline"
            onClick={handleButtonClick}
            text={resolvedButtonText}
            className="border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
          />
        )}
      </div>
      <div className="relative z-10 flex flex-1 flex-col items-center justify-start pt-6">
        <div className="w-full max-w-sm space-y-3 text-center">
          <h1 className="text-3xl! font-medium text-white">{title}</h1>
          <p className="text-sm text-white/90">{message}</p>
        </div>
      </div>
      <div className="pointer-events-none absolute right-0 bottom-0 left-0 h-[75%] w-full overflow-hidden pb-10">
        <TextArea className="h-full w-full opacity-50" />
      </div>
      <PoweredByBadge />
    </div>
  );
}
