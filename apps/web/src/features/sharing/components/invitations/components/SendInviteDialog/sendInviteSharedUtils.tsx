"use client";

import * as React from "react";
import { Plural, Trans } from "@lingui/react/macro";

import { CalendarClock, FilePen, Send } from "@hvelv/ui/components/icons";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import type { SendMode } from "@/features/sharing/shared/invitations/shared.ts";
import type {
  SendOutcome,
  WizardStep,
} from "@/features/sharing/shared/invitations/templates/inviteForm.ts";

export type Success = {
  outcome: SendOutcome;
  recipientCount: number;
  scheduledAtIso: string | null;
};

export function stepLabel(step: WizardStep) {
  switch (step) {
    case "recipients":
      return <Trans>Step 1 of 3 - Add recipients</Trans>;
    case "message":
      return <Trans>Step 2 of 3 - Compose message</Trans>;
    case "review":
      return <Trans>Step 3 of 3 - Review and send</Trans>;
    case "done":
      return <Trans>Invitation campaign saved</Trans>;
  }
}

export const SEND_MODE_OPTIONS: {
  value: SendMode;
  title: React.ReactNode;
  description: React.ReactNode;
  icon: React.ReactNode;
}[] = [
  {
    value: "now",
    title: <Trans>Send now</Trans>,
    description: <Trans>Deliver invitations immediately</Trans>,
    icon: <Send className="h-4 w-4" />,
  },
  {
    value: "draft",
    title: <Trans>Save as draft</Trans>,
    description: <Trans>Save recipients and message without sending yet</Trans>,
    icon: <FilePen className="h-4 w-4" />,
  },
  {
    value: "schedule",
    title: <Trans>Schedule send</Trans>,
    description: <Trans>Pick a date and time to send automatically</Trans>,
    icon: <CalendarClock className="h-4 w-4" />,
  },
];

export function doneMessage(success: Success) {
  if (success.outcome === "draft") {
    return (
      <Plural
        value={success.recipientCount}
        one="Draft saved with # recipient."
        other="Draft saved with # recipients."
      />
    );
  }
  if (success.outcome === "scheduled" && success.scheduledAtIso) {
    return (
      <Trans>
        Scheduled for{" "}
        <FormattedDateTime
          date={success.scheduledAtIso}
          className="font-medium"
        />
        .
      </Trans>
    );
  }
  return (
    <Plural
      value={success.recipientCount}
      one="Your invitation was sent to # recipient."
      other="Your invitations were sent to # recipients."
    />
  );
}
