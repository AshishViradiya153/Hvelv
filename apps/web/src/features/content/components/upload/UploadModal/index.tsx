"use client";

import "@/styles/uppy.css";

import { useEffect, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import Uppy from "@uppy/core";
import Dashboard from "@uppy/react/dashboard";
import { useTheme } from "next-themes";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Label } from "@hvelv/ui/components/label";
import { Switch } from "@hvelv/ui/components/switch";

import {
  useAttachPlanFileGate,
  useFolderGate,
  usePlanFileGate,
  type FolderGate,
} from "@/features/billing";
import { AppBundleDropGuard } from "@/features/content/components/upload/AppBundleDropGuard";
import { NewFileLinkPermsSheet } from "@/features/content/components/upload/NewFileLinkPermsSheet";
import {
  approveSheetKey,
  toastApproveSkipped,
  useRoom,
  type RoomTreeRef,
} from "@/features/datarooms";
import { useActiveOrganization } from "@/features/organization";
import { dashboardProps } from "@/hooks/upload/dashboardProps";
import {
  useUppy,
  type UploadBody,
  type UploadMeta,
} from "@/hooks/upload/uppyContext";
import { bindUppyOrg } from "@/hooks/upload/uppyFactory";
import { useUppyInstance } from "@/hooks/upload/useUppyInstance";
import { getUploadNote } from "@/lib/constants/fileTypes";
import { setupUploadValidation } from "@/lib/utils/upload/uppyLimits";
import { useUppyLocale, type UppyFmSel } from "@/lib/utils/upload/uppyLocale";

import type { UploadResultType } from "./uploadMetadata";
import { useUploadModal } from "./useUploadModal";

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  // Close on upload-start; only safe for the long-lived global Uppy.
  closeOnUploadStart?: boolean | undefined;
  uppyInstance?: Uppy<UploadMeta, UploadBody> | undefined;
  folderId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  space?: "library" | "personal" | undefined;
  treeRef?: React.RefObject<RoomTreeRef | null> | undefined;
  skipDocumentCreation?: boolean | undefined;
  onUploadComplete?:
    ((result: UploadResultType) => void | Promise<void>) | undefined;
  title?: string | undefined;
  description?: string | undefined;
  note?: string | undefined;
  fileManagerSelectionType?: UppyFmSel | undefined;
  folderGate?: FolderGate | undefined;
  pageCountMapRef?: React.RefObject<Map<string, number | null>> | undefined;
  sheetNamesMapRef?: React.RefObject<Map<string, string[]>> | undefined;
}

export const UploadModal = ({
  isOpen,
  onClose,
  closeOnUploadStart,
  uppyInstance: providedUppy,
  folderId,
  dataRoomId,
  space,
  treeRef,
  skipDocumentCreation = false,
  onUploadComplete,
  title: titleProp,
  description: descriptionProp,
  note,
  fileManagerSelectionType = "both",
  folderGate: parentFolderGate,
  pageCountMapRef: externalPageCountMapRef,
  sheetNamesMapRef: externalSheetNamesMapRef,
}: UploadModalProps) => {
  const { i18n, t } = useLingui();
  const title = titleProp ?? t`Upload Documents`;
  const description =
    descriptionProp ?? t`Upload document to your organization`;
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const { theme } = useTheme();
  const { activeOrganization } = useActiveOrganization();
  const organizationSlug = activeOrganization?.slug ?? "";
  const { dataroom } = useRoom({
    organizationSlug,
    dataroomId: dataRoomId ?? "",
    enabled: Boolean(dataRoomId && organizationSlug),
  });
  const ownFolderGate = useFolderGate(organizationSlug, {
    bypass: Boolean(dataRoomId) || parentFolderGate != null,
  });
  const {
    ready: gateReady,
    fmMode,
    allowNested,
    LimitDialog: FolderLimitDialog,
  } = parentFolderGate ?? ownFolderGate;

  const uppyTheme = useMemo(() => {
    if (theme === "system") return "auto";
    if (theme === "dark") return "dark";
    return "light";
  }, [theme]);

  const resolvedSelectionType = fmMode(fileManagerSelectionType);
  const uppyLocale = useUppyLocale(title, resolvedSelectionType);

  const { pageCountMapRef: globalPageCountMapRef } = useUppy();

  // Dedicated Uppy instance: the page Dashboard shares one, so a modal-level
  // instance avoids conflicts with it.
  const localUppy = useUppyInstance(
    undefined,
    `${activeOrganization?.id ?? ""}:${activeOrganization?.slug ?? ""}`,
  );

  useEffect(() => {
    bindUppyOrg(localUppy, {
      id: activeOrganization?.id ?? "",
      slug: activeOrganization?.slug ?? "",
    });
  }, [localUppy, activeOrganization?.id, activeOrganization?.slug]);

  const uppy = providedUppy || localUppy;
  const usesProvidedUppy = Boolean(providedUppy);

  // The local instance has no owner to gate it, so the modal attaches the
  // plan gate + validation itself; provided instances are gated by hosts.
  const localPlanFiles = usePlanFileGate({
    organizationSlug,
    enabled: !usesProvidedUppy && Boolean(organizationSlug),
  });
  useAttachPlanFileGate(usesProvidedUppy ? null : localUppy, localPlanFiles);

  useEffect(() => {
    if (usesProvidedUppy) return;
    return setupUploadValidation(localUppy);
  }, [usesProvidedUppy, localUppy]);

  const {
    alsoInLibrary,
    setAlsoInLibraryForBatch,
    newFilePermsOpen,
    setNewFilePermsOpen,
    pendingPermDocs,
    setPendingPermDocs,
    newFilePermissionsLinks,
    setNewFilePermissionsLinks,
  } = useUploadModal({
    isOpen,
    onClose,
    closeOnUploadStart,
    uppy,
    usesProvidedUppy,
    folderId,
    dataRoomId,
    space,
    treeRef,
    skipDocumentCreation,
    onUploadComplete,
    activeOrganization: activeOrganization
      ? {
          id: activeOrganization.id,
          slug: activeOrganization.slug,
          region: activeOrganization.region ?? undefined,
        }
      : null,
    roomOnlyUploads: dataroom?.roomOnlyUploads,
    gateReady,
    allowNested,
    externalPageCountMapRef: externalPageCountMapRef ?? null,
    externalSheetNamesMapRef: externalSheetNamesMapRef ?? null,
    globalPageCountMapRef,
  });

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent
          data-upload-dialog="true"
          size="xlarge"
          className="max-h-[90vh] gap-0 overflow-hidden p-0"
          hideClose={false}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description.length !== 0 && (
              <DialogDescription className="sr-only">
                {description}
              </DialogDescription>
            )}
          </DialogHeader>
          <DialogSection className="flex flex-1 flex-col overflow-hidden pt-2">
            <div className="min-h-0 flex-1 overflow-hidden">
              <AppBundleDropGuard>
                <Dashboard
                  {...dashboardProps({
                    fileManagerSelectionType: resolvedSelectionType,
                  })}
                  uppy={uppy}
                  note={
                    note ||
                    getUploadNote(
                      tr,
                      usesProvidedUppy
                        ? (uppy.opts.restrictions.allowedFileTypes ?? [])
                        : localPlanFiles.extensions,
                    )
                  }
                  theme={uppyTheme}
                  locale={uppyLocale}
                />
              </AppBundleDropGuard>
            </div>
          </DialogSection>
          {dataRoomId ? (
            <DialogFooter className="sm:justify-between">
              <div className="flex items-center gap-1.5">
                <Label
                  htmlFor="upload-also-in-library"
                  className="text-sm leading-snug font-normal"
                >
                  {t`Also upload to All Documents`}
                </Label>
                <InfoIcon
                  size={14}
                  content={t`You can change the default for this room in Settings → Room-only uploads.`}
                />
              </div>
              <Switch
                id="upload-also-in-library"
                size="sm"
                checked={alsoInLibrary}
                onCheckedChange={setAlsoInLibraryForBatch}
              />
            </DialogFooter>
          ) : null}
        </DialogContent>
      </Dialog>

      {parentFolderGate == null ? FolderLimitDialog : null}
      {!usesProvidedUppy ? localPlanFiles.LimitDialog : null}

      <NewFileLinkPermsSheet
        key={approveSheetKey(pendingPermDocs, newFilePermissionsLinks)}
        open={newFilePermsOpen}
        documents={pendingPermDocs}
        links={newFilePermissionsLinks}
        dataRoomId={dataRoomId ?? null}
        organizationId={activeOrganization?.id ?? null}
        organizationSlug={activeOrganization?.slug ?? null}
        onClose={(reason) => {
          setNewFilePermsOpen(false);
          if (reason === "dismissed") {
            toastApproveSkipped((message) => i18n._(message));
          }
          setPendingPermDocs([]);
          setNewFilePermissionsLinks([]);
          onClose();
        }}
      />
    </>
  );
};
