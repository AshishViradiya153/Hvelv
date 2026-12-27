"use client";

import Link from "next/link";
import { Trans } from "@lingui/react/macro";

import { PUBLIC_LANDING_URL } from "@hvelv/shared/lib/brand";

export function PoweredByBadge() {
  return (
    <Link
      href={PUBLIC_LANDING_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="text-muted-foreground hover:text-foreground fixed right-4 bottom-4 z-10 text-xs transition-colors"
    >
      <Trans>
        Secure by <span className="text-foreground font-medium">Hvelv</span>
      </Trans>
    </Link>
  );
}
