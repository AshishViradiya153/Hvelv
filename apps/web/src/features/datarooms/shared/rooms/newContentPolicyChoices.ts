"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import type { DataroomNewContentPolicy } from "@/features/datarooms/shared/rooms/newContentPolicyTypes";

export type RoomNewContentPolicyChoice = {
  value: DataroomNewContentPolicy;
  title: string;
  description: string;
};

export function useNewContentPolicyChoices(): RoomNewContentPolicyChoice[] {
  const { t } = useLingui();

  return useMemo(
    () => [
      {
        value: "EXCLUDE",
        title: t`Don’t include them`,
        description: t`New files stay hidden on the link until you set permissions for them.`,
      },
      {
        value: "AUTO_INCLUDE",
        title: t`Include automatically (recommended)`,
        description: t`New folders and files inherit view and download from their parent folder (or destination folder for files) when the link already uses per-item permissions.`,
      },
      {
        value: "APPROVE_EACH",
        title: t`Let me approve each file`,
        description: t`After upload, choose view and download per link. Permissions are saved only when you apply.`,
      },
    ],
    [t],
  );
}

export type RoomLinkPolicyOption =
  | {
      kind: "inherit";
      value: "inherit";
      title: string;
    }
  | {
      kind: "policy";
      value: DataroomNewContentPolicy;
      title: string;
      body: string;
    };

export function useLinkPolicyRadioOptions(): RoomLinkPolicyOption[] {
  const { t } = useLingui();
  const policyChoices = useNewContentPolicyChoices();

  return useMemo(
    () => [
      {
        kind: "inherit" as const,
        value: "inherit" as const,
        title: t`Apply my account default`,
      },
      ...policyChoices.map((choice) => ({
        kind: "policy" as const,
        value: choice.value,
        title: choice.title,
        body: choice.description,
      })),
    ],
    [policyChoices, t],
  );
}
