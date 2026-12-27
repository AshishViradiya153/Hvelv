"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import type { UseFormReturn } from "react-hook-form";

import { validateLinkUrl } from "@/lib/link/validateLinkUrl";

import {
  useExternalDocSubmit,
  type ExternalDocResolution,
  type ExternalDocSubmitLabels,
} from "../useExternalDocSubmit";
import type { LinkValues } from "./useLinkDialog";

interface LinkDialogSubmitOptions {
  form: UseFormReturn<LinkValues>;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  mode?: "create" | "version" | undefined;
  documentId?: string | undefined;
  dataRoomId?: string | null | undefined;
  folderId?: string | null | undefined;
  organizationSlug?: string | null | undefined;
  organizationId: string;
}

export function useLinkDialogSubmit(options: LinkDialogSubmitOptions) {
  const { t } = useLingui();
  const labels = useMemo<ExternalDocSubmitLabels>(
    () => ({
      loadingVersion: t`Adding link version...`,
      loadingCreate: t`Adding link...`,
      versionFailed: t`Failed to add link version`,
      createFailed: t`Failed to add link`,
      addedSuccess: (documentName) =>
        t`"${documentName}" has been added to your documents`,
      promptFailureDescription: t`Link was added; you can set link file permissions later.`,
      promptLogLabel: "listApproveLinks failed after link add to dataroom:",
      saveErrorLogPrefix: "Error saving link URL:",
    }),
    [t],
  );
  const resolve = useCallback(
    (data: LinkValues): ExternalDocResolution => {
      const validation = validateLinkUrl(data.linkUrl);
      if (!validation.success) {
        return {
          ok: false,
          title: t`Invalid link URL`,
          description: validation.error,
        };
      }
      return {
        ok: true,
        externalUri: validation.url,
        documentName:
          data.linkName.trim() ||
          validation.hostname.replace(/^www\./, "") ||
          t`Link`,
      };
    },
    [t],
  );
  const submit = useExternalDocSubmit<LinkValues>({
    ...options,
    type: "link",
    labels,
    resolve,
  });

  return {
    isPending: submit.isPending,
    handleLinkSubmit: submit.handleSubmit,
    handleApproveSheetClose: submit.handleApproveSheetClose,
    newFilePermsOpen: submit.newFilePermsOpen,
    pendingPermDocs: submit.pendingPermDocs,
    newFilePermissionsLinks: submit.newFilePermissionsLinks,
    promptRoomId: submit.promptRoomId,
  };
}
