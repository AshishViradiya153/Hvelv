"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { openTaskLink, type ChecklistEntry } from "@/features/datarooms";
import { toRequestError } from "@/lib/api/clientErrors";
import { downloadFile } from "@/lib/utils/file/downloadFile";

export function useTaskActions(linkId: string) {
  const { t } = useLingui();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const openLink = React.useCallback(
    async (task: ChecklistEntry) => {
      if (task.action.type !== "LINK") return;
      setBusyId(task.id);
      try {
        const res = await fetch(
          `/api/file-request/${linkId}/requests/${task.id}/open`,
          { method: "POST", credentials: "include" },
        );
        if (!res.ok) throw await toRequestError(res, t`Could not open link`);
        const data: unknown = await res.json();
        const linkUrl =
          typeof data === "object" &&
          data !== null &&
          "linkUrl" in data &&
          typeof data.linkUrl === "string"
            ? data.linkUrl
            : undefined;
        if (linkUrl) openTaskLink(linkUrl);
        else openTaskLink(task.action.linkUrl);
      } catch (error) {
        toast.error(t`Could not open link`, {
          description:
            error instanceof Error ? error.message : t`Please try again.`,
        });
      } finally {
        setBusyId(null);
      }
    },
    [linkId, t],
  );

  const downloadAction = React.useCallback(
    async (task: ChecklistEntry) => {
      if (task.action.type !== "FILE_DOWNLOAD") return;
      setBusyId(task.id);
      try {
        await downloadFile({
          endpoint: `/api/file-request/${linkId}/requests/${task.id}/download`,
          body: {},
          filename: task.action.documentName,
        });
      } catch (error) {
        toast.error(t`Download failed`, {
          description:
            error instanceof Error ? error.message : t`Please try again.`,
        });
      } finally {
        setBusyId(null);
      }
    },
    [linkId, t],
  );

  return { busyId, openLink, downloadAction };
}
