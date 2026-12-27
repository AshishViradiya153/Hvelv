"use client";

import { useCallback, useMemo } from "react";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { parsePageId } from "notion-utils";
import type { UseFormReturn } from "react-hook-form";

import { msgTr, type MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  useExternalDocSubmit,
  type ExternalDocResolution,
  type ExternalDocSubmitLabels,
} from "@/components/link/useExternalDocSubmit";

import type { NotionValues } from "./useNotionDialog";

function notionDocName(url: string, pageId: string, translate: MsgTr): string {
  try {
    const urlObj = new URL(url);
    const pathParts = urlObj.pathname.split("/").filter(Boolean);
    if (pathParts.length > 0) {
      const namePart = pathParts[pathParts.length - 1];
      if (namePart && namePart !== pageId) {
        return decodeURIComponent(namePart)
          .replace(/-/g, " ")
          .replace(/\b\w/g, (l) => l.toUpperCase());
      }
    }
  } catch {
    // unparsable page title: use the fallback
  }
  return translate(msg`Notion Page`);
}

interface NotionDialogSubmitOptions {
  form: UseFormReturn<NotionValues>;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  mode?: "create" | "version" | undefined;
  documentId?: string | undefined;
  dataRoomId?: string | null | undefined;
  folderId?: string | null | undefined;
  organizationSlug?: string | null | undefined;
  organizationId: string;
}

export function useNotionDialogSubmit(options: NotionDialogSubmitOptions) {
  const { i18n, t } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const labels = useMemo<ExternalDocSubmitLabels>(
    () => ({
      loadingVersion: t`Adding Notion version...`,
      loadingCreate: t`Adding Notion page...`,
      versionFailed: t`Failed to add Notion version`,
      createFailed: t`Failed to add Notion page`,
      addedSuccess: (documentName) =>
        t`"${documentName}" has been added to your documents`,
      promptFailureDescription: t`Notion page was added; you can set link file permissions later.`,
      promptLogLabel: "listApproveLinks failed after Notion add to dataroom:",
      saveErrorLogPrefix: "Error saving Notion URL:",
    }),
    [t],
  );
  const resolve = useCallback(
    (data: NotionValues): ExternalDocResolution => {
      const pageId = parsePageId(data.notionUrl);
      if (!pageId) {
        return {
          ok: false,
          title: t`Invalid Notion URL`,
          description: t`Please enter a valid Notion page URL`,
        };
      }
      return {
        ok: true,
        externalUri: data.notionUrl,
        documentName: notionDocName(data.notionUrl, pageId, tr),
      };
    },
    [t, tr],
  );
  const submit = useExternalDocSubmit<NotionValues>({
    ...options,
    type: "notion",
    labels,
    resolve,
  });

  return {
    isPending: submit.isPending,
    handleNotionSubmit: submit.handleSubmit,
    handleApproveSheetClose: submit.handleApproveSheetClose,
    newFilePermsOpen: submit.newFilePermsOpen,
    pendingPermDocs: submit.pendingPermDocs,
    newFilePermissionsLinks: submit.newFilePermissionsLinks,
    promptRoomId: submit.promptRoomId,
  };
}
