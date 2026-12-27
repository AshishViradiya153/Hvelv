"use client";

import { Trans } from "@lingui/react/macro";

import type { WelcomePageReturn } from "./useWelcomePage";

export function WelcomeHeader({
  formMessages,
}: {
  formMessages: WelcomePageReturn["formMessages"];
}) {
  return (
    <div className="mb-10 text-center">
      <h1 className="text-foreground mb-3 text-3xl font-bold">
        {formMessages.createOrganizationTitle}
      </h1>
      <p className="text-muted-foreground text-sm">
        <Trans>
          Let&#39;s set up your workspace. Fill in the details below to get
          started.
        </Trans>
      </p>
    </div>
  );
}
