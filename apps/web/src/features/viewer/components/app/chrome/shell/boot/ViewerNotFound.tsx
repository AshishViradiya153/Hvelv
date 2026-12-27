"use client";

import Link from "next/link";
import { Trans } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Link2OffIcon } from "@hvelv/ui/components/icons";
import { Logo } from "@hvelv/ui/components/logo";

import { NotFoundGridBackground } from "@/features/viewer/components/app/chrome/shell/boot/NotFoundGridBackground";

const APP_URL = process.env["NEXT_PUBLIC_APP_URL"] || "";

export function ViewerNotFound() {
  return (
    <NotFoundGridBackground>
      <Logo absolute {...(APP_URL ? { href: APP_URL } : {})} />

      <div className="relative z-10 flex flex-col items-center gap-8 px-6 text-center">
        <p className="text-foreground text-9xl leading-none font-bold tracking-tighter drop-shadow-2xl md:text-9xl">
          404
        </p>
        <div className="flex max-w-md flex-col gap-3">
          <h1 className="text-foreground text-2xl font-semibold md:text-3xl">
            <Trans>This link doesn’t exist or has expired</Trans>
          </h1>
          <p className="text-muted-foreground text-base md:text-lg">
            <Trans>
              The content may have been removed, or the link is no longer valid.
              If you have a new link, try opening that instead.
            </Trans>
          </p>
        </div>
        {APP_URL ? (
          <Button
            asChild
            className="bg-primary text-primary-foreground hover:bg-primary/90 mt-2 gap-2"
          >
            <Link href={APP_URL}>
              <Link2OffIcon className="size-4" />
              <Trans>Go to homepage</Trans>
            </Link>
          </Button>
        ) : null}
      </div>
    </NotFoundGridBackground>
  );
}
