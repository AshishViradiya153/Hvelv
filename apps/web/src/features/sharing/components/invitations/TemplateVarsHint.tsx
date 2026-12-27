"use client";

import { Trans } from "@lingui/react/macro";

import {
  TPL_VAR_CONTENT,
  TPL_VAR_ORG,
  TPL_VAR_SENDER,
} from "@/features/sharing/shared/invitations/shared.ts";

const monoClassName = "text-foreground font-mono text-xs";

export function TemplateVarsHint() {
  const orgVar = TPL_VAR_ORG;
  const contentVar = TPL_VAR_CONTENT;
  const senderVar = TPL_VAR_SENDER;

  return (
    <Trans>
      Use <span className={monoClassName}>{orgVar}</span>,{" "}
      <span className={monoClassName}>{contentVar}</span>, and{" "}
      <span className={monoClassName}>{senderVar}</span>
    </Trans>
  );
}
