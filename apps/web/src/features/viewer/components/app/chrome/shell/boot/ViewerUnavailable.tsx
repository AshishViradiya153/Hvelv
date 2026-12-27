"use client";

import { Trans } from "@lingui/react/macro";

import { Link2OffIcon } from "@hvelv/ui/components/icons";
import { Logo } from "@hvelv/ui/components/logo";

import { NotFoundGridBackground } from "@/features/viewer/components/app/chrome/shell/boot/NotFoundGridBackground";

const APP_URL = process.env["NEXT_PUBLIC_APP_URL"] || "";

export type ViewerUnavailableReason = "inactive" | "archived";

export function ViewerUnavailable({
  reason,
}: {
  reason: ViewerUnavailableReason;
}) {
  const isArchived = reason === "archived";

  return (
    <NotFoundGridBackground>
      <Logo absolute {...(APP_URL ? { href: APP_URL } : {})} />

      <div className="relative z-10 flex flex-col items-center gap-6 px-6 text-center">
        <Link2OffIcon
          className="text-muted-foreground size-12"
          aria-hidden="true"
        />
        <div className="flex max-w-md flex-col gap-3">
          <h1 className="text-foreground text-2xl font-semibold md:text-3xl">
            {isArchived ? (
              <Trans>Link archived</Trans>
            ) : (
              <Trans>Link inactive</Trans>
            )}
          </h1>
          <p className="text-muted-foreground text-base md:text-lg">
            {isArchived ? (
              <Trans>
                This link has been archived and is no longer available.
              </Trans>
            ) : (
              <Trans>
                This link is currently inactive and cannot be accessed. contact
                sender to reactivate it.
              </Trans>
            )}
          </p>
        </div>
      </div>
      <p className="text-muted-foreground absolute bottom-2 text-base">
        <Trans>contact support if you believe this is an error.</Trans>
      </p>
    </NotFoundGridBackground>
  );
}
