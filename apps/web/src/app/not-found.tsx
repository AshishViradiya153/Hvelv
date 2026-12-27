import Link from "next/link";
import { Trans } from "@lingui/react/macro";
import { setI18n } from "@lingui/react/server";

import { Button } from "@hvelv/ui/components/button";
import { ArrowLeftIcon } from "@hvelv/ui/components/icons";
import { Logo } from "@hvelv/ui/components/logo";

import { NotFoundGridBackground } from "@/features/viewer";
import { getServerLinguiCatalog } from "@/lib/i18n/serverLingui";

export default async function NotFound() {
  // The global not-found boundary is rendered outside the root layout, so the
  // root shell's `setI18n` never reaches this subtree. Seed it here before any
  // RSC `Trans` in this tree renders.
  const { i18n } = await getServerLinguiCatalog();
  setI18n(i18n);

  return (
    <NotFoundGridBackground>
      <Logo absolute href="/" />

      <div className="relative z-10 flex flex-col items-center gap-8 px-6 text-center">
        <p className="text-foreground text-9xl leading-none font-bold tracking-tighter drop-shadow-2xl md:text-9xl">
          404
        </p>
        <div className="flex max-w-md flex-col gap-3">
          <h1 className="text-foreground text-2xl font-semibold md:text-3xl">
            <Trans>This page slipped through the cracks</Trans>
          </h1>
          <p className="text-muted-foreground text-base md:text-lg">
            <Trans>
              The link might be broken, or the page may have been moved. Let’s
              get you back on track.
            </Trans>
          </p>
        </div>
        <Button
          asChild
          className="bg-primary text-primary-foreground hover:bg-primary/90 mt-2 gap-2"
        >
          <Link href="/">
            <ArrowLeftIcon className="size-4" />
            <Trans>Back to home</Trans>
          </Link>
        </Button>
      </div>
    </NotFoundGridBackground>
  );
}
