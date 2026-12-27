"use client";

import { Trans } from "@lingui/react/macro";

import { Link2OffIcon } from "@hvelv/ui/components/icons";
import { Logo } from "@hvelv/ui/components/logo";

import { NotFoundGridBackground } from "@/features/viewer/components/app/chrome/shell/boot/NotFoundGridBackground";

const APP_URL = process.env["NEXT_PUBLIC_APP_URL"] || "";

/** Shown inside the embed viewer when the link owner disabled embedding. */
export function ViewerEmbedDisabled() {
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
            <Trans>Embedding is disabled</Trans>
          </h1>
          <p className="text-muted-foreground text-base md:text-lg">
            <Trans>
              The owner of this link has not enabled embedding. Open the
              original link to view the content.
            </Trans>
          </p>
        </div>
      </div>
    </NotFoundGridBackground>
  );
}
