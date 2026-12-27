"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { asLinkId, type LinkId } from "@hvelv/shared/lib/ids";

import { togglesToPerms } from "@/features/sharing";
import { applyApprovePerms } from "@/lib/actions/linkPerms";
import {
  invalidateOrgUrls,
  invalidateRoomCaches,
} from "@/lib/query/invalidation";
import { apiRoomLinkPermsUrl } from "@/lib/utils/routes/apiRoutes";

import type { NewFilePermDoc, NewFilePermLink } from "./index";

export type LinkSelection = { canView: boolean; canDownload: boolean };

type SelectionsByDocument = Record<string, Record<string, LinkSelection>>;

const DEFAULT_LINK_SELECTION: LinkSelection = {
  canView: true,
  canDownload: false,
};

interface NewFilePermsOptions {
  documents: NewFilePermDoc[];
  links: NewFilePermLink[];
  dataRoomId: string | null;
  organizationId: string | null;
  organizationSlug: string | null;
  onClose: (reason: "applied" | "dismissed") => void;
}

export function useNewFileLinkPermsSheet({
  documents,
  links,
  dataRoomId,
  organizationId,
  organizationSlug,
  onClose,
}: NewFilePermsOptions) {
  const { t } = useLingui();
  const isBulk = documents.length > 1;
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(
    () => documents[0]?.id ?? null,
  );
  const [selectionsByDoc, setSelectionsByDoc] = useState<SelectionsByDocument>(
    {},
  );
  const [saving, setSaving] = useState(false);
  const [showUnsavedCloseConfirm, setShowUnsavedCloseConfirm] = useState(false);
  const suppressDismissRef = useRef(false);

  const hasUnsavedSelections = useMemo(() => {
    for (const doc of documents) {
      const row = selectionsByDoc[doc.id];
      if (!row) continue;
      for (const link of links) {
        if (row[link.id] !== undefined) return true;
      }
    }
    return false;
  }, [documents, links, selectionsByDoc]);

  const activeDocumentId = isBulk
    ? selectedDocumentId
    : (documents[0]?.id ?? null);

  const setSelectionsForDocLink = useCallback(
    (docKey: string, linkId: string, toggles: string[]) => {
      setSelectionsByDoc((prev) => {
        const prevRow = prev[docKey] ?? {};
        const prevChoice = prevRow[linkId];
        const priorDownload = prevChoice?.canDownload ?? false;
        const next = togglesToPerms(toggles, priorDownload);

        const isDefault =
          next.canView === DEFAULT_LINK_SELECTION.canView &&
          next.canDownload === DEFAULT_LINK_SELECTION.canDownload;

        if (isDefault && !prevChoice) return prev;
        if (
          prevChoice &&
          prevChoice.canView === next.canView &&
          prevChoice.canDownload === next.canDownload
        ) {
          return prev;
        }

        if (isDefault && prevChoice && Object.keys(prevRow).length === 1) {
          const rest: SelectionsByDocument = { ...prev };
          delete rest[docKey];
          return rest;
        }

        const nextRow = { ...prevRow };
        if (isDefault) {
          delete nextRow[linkId];
        } else {
          nextRow[linkId] = next;
        }

        return { ...prev, [docKey]: nextRow };
      });
    },
    [],
  );

  const requestClose = useCallback(
    (reason: "dismissed") => {
      setShowUnsavedCloseConfirm(false);
      onClose(reason);
    },
    [onClose],
  );

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next) {
        if (suppressDismissRef.current) {
          suppressDismissRef.current = false;
          return;
        }
        if (saving) return;
        if (hasUnsavedSelections) {
          setShowUnsavedCloseConfirm(true);
          return;
        }
        requestClose("dismissed");
      }
    },
    [hasUnsavedSelections, requestClose, saving],
  );

  const disableViewForAllLinks = useCallback(() => {
    if (!activeDocumentId || links.length === 0) return;
    setSelectionsByDoc((prev) => ({
      ...prev,
      [activeDocumentId]: Object.fromEntries(
        links.map((l) => [l.id, { canView: false, canDownload: false }]),
      ),
    }));
  }, [activeDocumentId, links]);

  const handleApply = useCallback(async () => {
    if (documents.length === 0 || !dataRoomId || !organizationId) {
      toast.error(t`Missing dataroom context`, {
        description: t`Open this from a dataroom after adding or uploading files.`,
      });
      return;
    }

    setSaving(true);
    try {
      const batchItems: Array<{
        documentId: string;
        approvals: Array<{
          linkId: LinkId;
          canView: boolean;
          canDownload: boolean;
        }>;
      }> = [];

      for (const doc of documents) {
        const row = selectionsByDoc[doc.id] ?? {};
        const approvals: Array<{
          linkId: LinkId;
          canView: boolean;
          canDownload: boolean;
        }> = [];
        for (const l of links) {
          const choice = row[l.id] ?? DEFAULT_LINK_SELECTION;
          approvals.push({
            linkId: asLinkId(l.id),
            canView: choice.canView,
            canDownload: choice.canDownload,
          });
        }
        batchItems.push({ documentId: doc.id, approvals });
      }

      const applyOperation = (async () => {
        const res = await applyApprovePerms({
          organizationId,
          dataRoomId,
          items: batchItems,
        });
        if (!res.success) {
          throw new Error(res.error);
        }
        if (organizationSlug) {
          await Promise.all([
            invalidateRoomCaches(organizationSlug, dataRoomId),
            ...links.map((l) =>
              invalidateOrgUrls(
                apiRoomLinkPermsUrl(organizationSlug, dataRoomId, l.id),
                organizationSlug,
              ),
            ),
          ]);
        }
      })();

      toast.promise(applyOperation, {
        loading: t`Applying permissions…`,
        success: t`Permissions applied`,
        error: (e) =>
          e instanceof Error ? e.message : t`Could not apply permissions`,
      });
      try {
        await applyOperation;
      } catch {
        return;
      }

      suppressDismissRef.current = true;
      onClose("applied");
    } finally {
      setSaving(false);
    }
  }, [
    dataRoomId,
    documents,
    links,
    onClose,
    organizationId,
    organizationSlug,
    selectionsByDoc,
    t,
  ]);

  const rowSelections = useMemo(() => {
    if (!activeDocumentId) return {};
    const overrides = selectionsByDoc[activeDocumentId] ?? {};
    const out: Record<string, LinkSelection> = {};
    for (const l of links) {
      out[l.id] = overrides[l.id] ?? DEFAULT_LINK_SELECTION;
    }
    return out;
  }, [activeDocumentId, links, selectionsByDoc]);

  const activeDocument = useMemo(
    () =>
      documents.find((document) => document.id === activeDocumentId) ?? null,
    [documents, activeDocumentId],
  );

  const activeDocName = activeDocument?.name ?? t`Document`;

  return {
    isBulk,
    saving,
    hasUnsavedSelections,
    activeDocumentId,
    rowSelections,
    activeDocument,
    activeDocName,
    showUnsavedCloseConfirm,
    setShowUnsavedCloseConfirm,
    setSelectedDocumentId,
    setSelectionsForDocLink,
    requestClose,
    handleOpenChange,
    disableViewForAllLinks,
    handleApply,
  };
}
