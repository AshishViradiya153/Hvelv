"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { Form } from "@hvelv/ui/components/form";
import { Eye, Settings } from "@hvelv/ui/components/icons";
import {
  ResizableSheetContent,
  Sheet,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";
import { Switch } from "@hvelv/ui/components/switch";

import { InputField } from "@/components/common/forms/InputField";
import { TextareaField } from "@/components/common/forms/TextareaField";
import { SheetBody, SheetFooterSplit } from "@/components/common/SheetLayout";
import { UnsavedChangesDialog } from "@/components/common/UnsavedChangesDialog";
import { useUnsavedCloseGuard } from "@/components/common/useUnsavedCloseGuard";
import {
  featureToggle,
  linkDomainFeature,
  useAdvancedGate,
} from "@/features/billing";
import { useAgreementsWithIncluded } from "@/features/content";
import { useWatermarkOptions } from "@/features/documents";
import { LinkUrlInput } from "@/features/links/components/fields/LinkUrlInput";
import { useLinkFormPlanReclamp } from "@/features/links/components/hooks/sheet/useLinkFormPlanReclamp";
import { useLinkLoad } from "@/features/links/components/hooks/sheet/useLinkLoad";
import { useLinkPreset } from "@/features/links/components/hooks/sheet/useLinkPreset";
import { useAsyncGeneration } from "@/features/links/components/hooks/useAsyncGeneration";
import { useCollectManage } from "@/features/links/components/hooks/useCollectManage";
import { useCreateLinkFlows } from "@/features/links/components/hooks/useCreateLinkFlows";
import { useCreateLinkSheetOpen } from "@/features/links/components/hooks/useCreateLinkSheetOpen";
import { useCreateLinkSubmit } from "@/features/links/components/hooks/useCreateLinkSubmit";
import { useFileRequestDestination } from "@/features/links/components/hooks/useFileRequestDestination";
import { useFormChangeDetection } from "@/features/links/components/hooks/useFormChangeDetection";
import { useLinkSectionAttachment } from "@/features/links/components/hooks/useLinkSections";
import { useRoomUploadFolder } from "@/features/links/components/hooks/useRoomFolders";
import { createLinkSchema } from "@/features/links/components/schemas/CreateLinkSheet.schema";
import {
  buildDefaultValues,
  type CreateLinkSheetProps,
  type LinkValues,
} from "@/features/links/components/types/CreateLinkSheet.defaults";
import { resolveLinkUrl } from "@/features/links/components/utils/linkUrl";
import { getLinkCreateContext } from "@/features/links/shared/core/linkCreateContext.ts";
import {
  useBrandKits,
  useDomains,
  useOrganization,
} from "@/features/organization";
import {
  isDataroomViewerUpload,
  SendInviteDialog,
  toInviteContext,
  useGroups,
} from "@/features/sharing";
import { useCreateTagOption } from "@/features/tags";
import { pickDefaultBrandKitId } from "@/features/viewer";
import { useLocalStorageQuery } from "@/hooks/query/useLocalStorage";
import { voidCallback } from "@/lib/utils/voidCallback";

import { CreateLinkGroups } from "./fields/CreateLinkGroups";
import { FileRequestFields } from "./fields/FileRequestFields";
import { LinkDataroomFields } from "./fields/LinkDataroomFields";
import { LinkIdentityFields } from "./fields/LinkIdentityFields";
import { LinkCreatedCard } from "./LinkCreatedCard";
import { LinkPermissionsSheet } from "./LinkPermissionsSheet";

export function CreateLinkSheet({
  isOpen,
  onClose,
  onSuccess,
  documentId,
  dataRoomId,
  organizationSlug,
  organizationId,
  linkPresets,
  agreements,
  linkId,
  mode = "create",
  audienceType: propAudienceType,
  groupId: preSelectedGroupId,
  viewOrientation: propViewOrientation,
  documentType,
  documentDownloadOnly = false,
  fileRequestMode = false,
  advGate: shared,
}: CreateLinkSheetProps) {
  const { t, i18n } = useLingui();
  const translate = useMemo(() => msgTr(i18n), [i18n]);
  const linkSchema = useMemo(
    () =>
      createLinkSchema(translate, {
        keepExistingPassword: mode === "edit",
      }),
    [translate, mode],
  );
  const initialAudienceType: "GENERAL" | "GROUP" | "TEAM" = preSelectedGroupId
    ? "GROUP"
    : propAudienceType || "GENERAL";
  const [audienceType, setAudienceType] = useState<
    "GENERAL" | "GROUP" | "TEAM"
  >(initialAudienceType);
  const watermarkConfigs = useWatermarkOptions(
    organizationSlug,
    organizationId,
  );

  const linkContext = useMemo(
    () =>
      getLinkCreateContext({
        documentType,
        documentDownloadOnly,
        isDataroom: Boolean(dataRoomId),
        fileRequestMode,
      }),
    [documentType, documentDownloadOnly, dataRoomId, fileRequestMode],
  );

  const hideWatermarkFields = linkContext.isWatermarkFencingExempt;
  const [uploadingMetaImage, setUploadingMetaImage] = useState(false);
  const [uploadingMetaFavicon, setUploadingMetaFavicon] = useState(false);
  const [linkEditFieldsMountKey, setLinkEditFieldsMountKey] = useState(0);
  const closeSheet = useCallback(() => {
    onClose();
  }, [onClose]);
  const {
    showPermissionsSidebar,
    setShowPermissionsSidebar,
    createdLinkId,
    setCreatedLinkId,
    postCreateInviteLink,
    pendingInvite,
    setPendingInvite,
    sendInvitationOpen,
    setSendInvitationOpen,
    setHasPendingPermChanges,
    resolvedInvite,
    clearPostCreateInviteLink,
    permissionsGuard,
    openPermissionsSidebar,
    finishCreateOpen: finishCreateFlows,
  } = useCreateLinkFlows({ isOpen, onSuccess, closeSheet });
  const owned = useAdvancedGate(
    organizationSlug,
    "emailInvites",
    shared == null &&
      (isOpen ||
        postCreateInviteLink != null ||
        pendingInvite != null ||
        sendInvitationOpen),
  );
  const advGate = shared ?? owned;
  const isDataroomLink = Boolean(dataRoomId) && !fileRequestMode;
  const notifyLock = advGate.feature("linkNotify");
  const emailAuthenticatedLock = advGate.feature("emailAuthenticated");
  const secureLock = advGate.feature("linkSecure");
  const screenFencingLock = advGate.feature("screenFencing");
  const ndaLock = advGate.feature("oneClickNda");
  const indexLock = advGate.feature("indexFile");
  const searchLock = advGate.feature("documentSearch");
  const collectLock = advGate.feature("collect");
  const managedUploadsLock = advGate.feature("viewerManagedUploads");
  const domainLock = advGate.feature(linkDomainFeature(isDataroomLink));
  const slugLock = advGate.feature("linkSlug");
  const clampOptions = useMemo(
    () => ({ dataroomLink: isDataroomLink }),
    [isDataroomLink],
  );
  const { organization } = useOrganization({
    organizationSlug,
    enabled: isOpen,
  });
  const { brandKits } = useBrandKits({
    organizationSlug,
    organizationId,
    enabled: isOpen,
  });
  const [selectedAgreementId, setSelectedAgreementId] = useState<
    string | undefined
  >(undefined);
  const asyncGeneration = useAsyncGeneration();
  const {
    tagOptions,
    handleCreateTag,
    LimitDialog: TagLimitDialog,
  } = useCreateTagOption(organizationSlug, organizationId);

  const fileRequestDestination = useFileRequestDestination({
    enabled: isOpen && fileRequestMode,
    organizationId,
  });

  const [fileRequestFolderUpload, setFileRequestFolderUpload] = useState(false);
  const fileRequestManage = useCollectManage();
  const [viewerUpload, setViewerUpload] = useState(false);
  const {
    options: sectionOptions,
    totalSections,
    loading: sectionsLoading,
    loadError: sectionsError,
    sectionIds: boardSectionIds,
    setSectionIds: setBoardSectionIds,
    createSection,
    reset: resetBoardSection,
    hydrate: hydrateBoardSection,
  } = useLinkSectionAttachment({
    dataRoomId,
    organizationId,
    enabled: isOpen && !fileRequestMode && Boolean(dataRoomId),
  });
  const {
    folders: viewerFolders,
    folderId: viewerUploadFolder,
    setFolderId: setViewerUploadFolder,
    reset: resetViewerUploadFolder,
    hydrate: hydrateViewerUploadFolder,
  } = useRoomUploadFolder({
    enabled: isOpen && !fileRequestMode && Boolean(dataRoomId),
    organizationId,
    dataRoomId,
  });
  const collectToggle = featureToggle(collectLock);
  const manageToggle = featureToggle(managedUploadsLock);
  const effectiveViewerUpload = collectLock.locked ? false : viewerUpload;
  const effectiveUpdateMode = managedUploadsLock.locked
    ? "none"
    : fileRequestManage.updateMode;
  const effectiveDeleteEnabled = managedUploadsLock.locked
    ? false
    : fileRequestManage.deleteEnabled;

  const syncManagePermissions = useCallback(
    () => (managedUploadsLock.locked ? [] : fileRequestManage.getPerms()),
    [managedUploadsLock.locked, fileRequestManage],
  );

  const { agreements: allAgreements } = useAgreementsWithIncluded({
    organizationSlug,
    baseAgreements: agreements,
    includeAgreementIds: selectedAgreementId
      ? [selectedAgreementId]
      : undefined,
    enabled: isOpen && !!selectedAgreementId,
  });

  const [isMinimalView, setIsMinimalView] = useLocalStorageQuery<boolean>(
    "minimal-view",
    true,
  );

  const form = useForm<LinkValues>({
    resolver: zodResolver(linkSchema),
    defaultValues: buildDefaultValues(
      documentDownloadOnly,
      preSelectedGroupId,
      propViewOrientation,
      fileRequestMode,
    ),
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });

  const handleViewerUploadChange = useCallback(
    (next: boolean) => {
      collectToggle.onCheckedChange?.(next, (value) => {
        setViewerUpload(value);
        if (value) {
          form.setValue("emailProtected", true, { shouldValidate: false });
          form.setValue("emailAuthenticated", true, { shouldValidate: false });
        }
      });
    },
    [collectToggle, form],
  );

  const uploadCapsActive = fileRequestMode || effectiveViewerUpload;

  const getLinkFormExtraValues = useCallback(
    () => ({
      fileRequestMode,
      fileRequestDestinationMode: fileRequestDestination.mode,
      fileRequestOrgFolderId: fileRequestDestination.orgFolderId,
      fileRequestRoom: fileRequestDestination.dataRoomId,
      fileRequestFolderId: fileRequestDestination.dataRoomFolderId,
      fileRequestFolderUpload: uploadCapsActive
        ? fileRequestFolderUpload
        : false,
      managePermissions: uploadCapsActive ? syncManagePermissions() : [],
      audienceType,
      viewerUpload: effectiveViewerUpload,
      viewerUploadFolder,
      ...(fileRequestMode ? {} : { boardSectionIds }),
    }),
    [
      fileRequestMode,
      fileRequestDestination.mode,
      fileRequestDestination.orgFolderId,
      fileRequestDestination.dataRoomId,
      fileRequestDestination.dataRoomFolderId,
      uploadCapsActive,
      fileRequestFolderUpload,
      syncManagePermissions,
      audienceType,
      effectiveViewerUpload,
      viewerUploadFolder,
      boardSectionIds,
    ],
  );

  const { hasChanges, updateInitialValues, resetInitialValues } =
    useFormChangeDetection({
      form,
      isOpen,
      getExtraValues: getLinkFormExtraValues,
    });

  const {
    isLoadingPreset,
    setIsLoadingPreset,
    loadPreset,
    handlePresetChange,
  } = useLinkPreset({
    form,
    organizationId,
    asyncGeneration,
    linkContext,
    isLocked: advGate.isLocked,
    clampOptions,
    updateInitialValues,
    setSelectedAgreementId,
    setViewerUpload,
    collectLocked: collectLock.locked,
    brandKits,
    resetBoardSection,
    documentDownloadOnly,
    preSelectedGroupId,
    propViewOrientation,
    fileRequestMode,
  });

  const { isLinkDetailLoading, loadLink } = useLinkLoad({
    organizationId,
    mode,
    initiallyLoading: (mode === "edit" || mode === "duplicate") && !!linkId,
    asyncGeneration,
    form,
    documentDownloadOnly,
    preSelectedGroupId,
    propViewOrientation,
    fileRequestMode,
    linkContext,
    isLocked: advGate.isLocked,
    clampOptions,
    setSelectedAgreementId,
    setAudienceType,
    fileRequestDestination,
    setFileRequestFolderUpload,
    managedUploadsLocked: managedUploadsLock.locked,
    fileRequestManage,
    dataRoomId,
    collectLocked: collectLock.locked,
    setViewerUpload,
    resetBoardSection,
    hydrateBoardSection,
    hydrateViewerUploadFolder,
    setLinkEditFieldsMountKey,
    updateInitialValues,
  });

  const { groups } = useGroups({
    organizationSlug,
    organizationId,
    dataRoomId,
    enabled: !fileRequestMode && audienceType === "GROUP" && !!dataRoomId,
  });

  const { domains } = useDomains({
    organizationSlug,
    organizationId,
    archived: false,
    pageSize: 100,
    enabled: isOpen,
    select: "minimal",
  });

  const {
    showCloseDialog: confirmPermsClose,
    setShowCloseDialog: setConfirmPermsClose,
    discardAndClose: discardPermissionsAndClose,
    handleOpenChange: handlePermissionsOpenChange,
    guardDismiss: guardPermissionsDismiss,
  } = permissionsGuard;

  const isDataroomUpload = isDataroomViewerUpload({
    fileRequestMode,
    dataRoomId,
    viewerUpload: effectiveViewerUpload,
  });

  const hasSection = boardSectionIds.length > 0;
  const emailAuthLocked = fileRequestMode || isDataroomUpload || hasSection;
  const emailProtectedLocked =
    audienceType === "GROUP" ||
    fileRequestMode ||
    isDataroomUpload ||
    hasSection;

  useEffect(() => {
    if (emailProtectedLocked) {
      form.setValue("emailProtected", true, { shouldValidate: false });
    }
    if (emailAuthLocked) {
      form.setValue("emailAuthenticated", true, { shouldValidate: false });
    }
  }, [emailProtectedLocked, emailAuthLocked, form]);

  useEffect(() => {
    if (!isOpen) return;
    if (!fileRequestMode && !dataRoomId) return;
    if (!managedUploadsLock.ready || !managedUploadsLock.locked) return;
    if (fileRequestManage.perms.length === 0) return;
    fileRequestManage.reset();
    updateInitialValues();
  }, [
    isOpen,
    fileRequestMode,
    dataRoomId,
    managedUploadsLock.ready,
    managedUploadsLock.locked,
    fileRequestManage,
    updateInitialValues,
  ]);

  useLinkFormPlanReclamp({
    form,
    isOpen,
    advGate,
    clampOptions,
    locks: {
      notify: notifyLock,
      emailAuthenticated: emailAuthenticatedLock,
      secure: secureLock,
      screenFencing: screenFencingLock,
      nda: ndaLock,
      index: indexLock,
      search: searchLock,
      slug: slugLock,
      domain: domainLock,
    },
    updateInitialValues,
  });

  useEffect(() => {
    if (hideWatermarkFields) {
      form.setValue("enableWatermark", false, { shouldValidate: false });
    }
    if (linkContext.isMedia || !linkContext.isPageConvertible) {
      form.setValue("enableCustomFields", false, { shouldValidate: false });
      form.setValue("customFields", [], { shouldValidate: false });
    }
  }, [
    hideWatermarkFields,
    linkContext.isMedia,
    linkContext.isPageConvertible,
    form,
  ]);

  function resetCreateForm() {
    const defaultPreset = linkPresets.find((preset) => preset.isDefault);
    const defaultBrandKitId = pickDefaultBrandKitId(brandKits);
    const availableDomains = domains.filter(
      (domain) => domain.verified && !domain.archived,
    );
    const primaryDomain = availableDomains.find(
      (availableDomain) => availableDomain.primary,
    );
    const baseValues = buildDefaultValues(
      documentDownloadOnly,
      preSelectedGroupId,
      propViewOrientation,
      fileRequestMode,
    );
    form.reset({
      ...baseValues,
      presetId: defaultPreset?.id || "",
      brandKitId: defaultBrandKitId,
      groupId: preSelectedGroupId || undefined,
      domainId: domainLock.locked ? undefined : primaryDomain?.id || undefined,
    });
  }

  function finishCreateOpen() {
    const defaultPreset = linkPresets.find((preset) => preset.isDefault);
    const defaultPresetId = defaultPreset?.id || "";
    setAudienceType(initialAudienceType);
    finishCreateFlows();
    fileRequestDestination.reset();
    setFileRequestFolderUpload(false);
    fileRequestManage.reset();
    setViewerUpload(false);
    resetBoardSection();
    resetViewerUploadFolder();
    updateInitialValues();
    const livePresetId = form.getValues("presetId") || "";
    const livePresetExists =
      livePresetId !== "" &&
      linkPresets.some((preset) => preset.id === livePresetId);
    if (!livePresetExists && livePresetId !== "") {
      form.setValue("presetId", "", { shouldDirty: false });
    }
    const defaultBrandKitId = pickDefaultBrandKitId(brandKits);
    if (
      defaultPresetId &&
      (!livePresetExists || livePresetId === defaultPresetId)
    ) {
      form.setValue("presetId", defaultPresetId, { shouldDirty: false });
      void loadPreset(defaultPresetId);
    } else if (defaultBrandKitId) {
      const liveKitId = form.getValues("brandKitId") || "";
      if (!liveKitId || liveKitId === defaultBrandKitId) {
        form.setValue("brandKitId", defaultBrandKitId, { shouldDirty: false });
      }
    }
  }

  useEffect(() => {
    if (!isOpen || mode !== "create") return;
    const defaultBrandKitId = pickDefaultBrandKitId(brandKits);
    if (!defaultBrandKitId) return;
    const live = form.getValues("brandKitId") || "";
    if (live) return;
    form.setValue("brandKitId", defaultBrandKitId, { shouldDirty: false });
  }, [brandKits, form, isOpen, mode]);

  useCreateLinkSheetOpen({
    isOpen,
    mode,
    linkId,
    asyncGen: asyncGeneration,
    onCreateOpenSync: resetCreateForm,
    onCreateOpenAsync: finishCreateOpen,
    onEditOpen: voidCallback(loadLink),
    onSheetClose: () => {
      queueMicrotask(() => setIsLoadingPreset(false));
    },
  });

  const {
    handleSubmit,
    handlePreview,
    resetFormState,
    isBusy,
    isSubmitPending,
    isPreviewPending,
  } = useCreateLinkSubmit({
    form,
    mode,
    linkId,
    documentId,
    dataRoomId,
    organizationId,
    organizationSlug,
    audienceType,
    documentType,
    documentDownloadOnly,
    fileRequestMode,
    fileRequestDestination,
    fileRequestFolderUpload,
    effectiveViewerUpload,
    viewerUploadFolder,
    boardSectionIds,
    syncManagePermissions,
    advGate,
    clampOptions,
    domains,
    onSuccess,
    closeSheet,
    resetInitialValues,
    setCreatedLinkId,
    setPendingInvite,
    setHasPendingPermChanges,
    setShowPermissionsSidebar,
  });

  const {
    showCloseDialog,
    setShowCloseDialog,
    requestClose,
    discardAndClose,
    handleOpenChange: handleSheetOpenChange,
    guardDismiss,
  } = useUnsavedCloseGuard({
    hasChanges,
    onClose: closeSheet,
    onReset: resetFormState,
  });

  return (
    <>
      <UnsavedChangesDialog
        isOpen={showCloseDialog}
        onOpenChange={setShowCloseDialog}
        onDiscard={discardAndClose}
        onCancel={() => setShowCloseDialog(false)}
        description={
          mode === "edit"
            ? t`You have unsaved changes to this link. Discard them and close the editor?`
            : mode === "duplicate"
              ? t`You have unsaved changes to this duplicate. Discard them and close?`
              : undefined
        }
      />

      <Sheet open={isOpen} onOpenChange={handleSheetOpenChange}>
        <ResizableSheetContent
          storageKey="create-link-sheet-width"
          defaultWidth={768}
          minWidth={420}
          className="flex w-full flex-col gap-0"
          onInteractOutside={guardDismiss}
          onEscapeKeyDown={guardDismiss}
        >
          <SheetHeader>
            <div className="flex items-center gap-3">
              <SheetTitle>
                {fileRequestMode
                  ? mode === "edit"
                    ? t`Edit collect link`
                    : mode === "duplicate"
                      ? t`Duplicate collect link`
                      : t`Create collect link`
                  : mode === "edit"
                    ? t`Edit link`
                    : mode === "duplicate"
                      ? t`Duplicate link`
                      : audienceType === "GROUP"
                        ? t`Create group link`
                        : t`Create link`}
              </SheetTitle>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="minimal-view-toggle"
                  className="text-muted-foreground text-xs"
                >
                  <Trans>Minimal view</Trans>
                </label>
                <Switch
                  id="minimal-view-toggle"
                  checked={isMinimalView}
                  onCheckedChange={setIsMinimalView}
                />
              </div>
            </div>
            <SheetDescription className={isMinimalView ? "sr-only" : undefined}>
              {fileRequestMode
                ? t`Choose where files are saved, then set the same access options as any other link, password, email rules, agreements, and more.`
                : mode === "edit"
                  ? t`Update link settings for this document.`
                  : mode === "duplicate"
                    ? t`Create a copy of this link with the same settings.`
                    : audienceType === "GROUP"
                      ? t`Create a new group link. Select a group to manage viewer access.`
                      : t`Create a new link for this document. You can select a preset to auto-fill settings or configure manually.`}
            </SheetDescription>
          </SheetHeader>

          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(handleSubmit)}
              className="relative flex h-full min-h-0 flex-col"
              aria-busy={mode === "edit" && isLinkDetailLoading}
            >
              {mode === "edit" && isLinkDetailLoading ? (
                <div
                  className="bg-primary/70 pointer-events-none absolute top-0 right-0 left-0 z-10 h-0.5 animate-pulse"
                  aria-hidden
                />
              ) : null}
              <SheetBody
                key={
                  mode === "edit" || mode === "duplicate"
                    ? `link-fields-${linkId}-${linkEditFieldsMountKey}`
                    : "link-fields-create"
                }
              >
                <InputField<LinkValues>
                  control={form.control}
                  name="name"
                  label={t`Link name`}
                  placeholder={t`e.g., Public Share, Client Review`}
                  description={t`A descriptive name for this link`}
                />

                {fileRequestMode ? (
                  <TextareaField<LinkValues>
                    control={form.control}
                    name="description"
                    label={t`Description`}
                    placeholder={t`e.g., Upload your Q1 invoices and receipts here`}
                    description={t`Shown to recipients on the upload page`}
                    rows={3}
                    disabled={isBusy}
                  />
                ) : null}

                <LinkUrlInput
                  control={form.control}
                  organizationSlug={organizationSlug}
                  isPending={isBusy}
                  domains={domains}
                  linkId={mode === "edit" ? linkId : undefined}
                  lock={domainLock}
                  slugLock={slugLock}
                />

                <LinkIdentityFields
                  control={form.control}
                  organizationSlug={organizationSlug}
                  isBusy={isBusy}
                  fileRequestMode={fileRequestMode}
                  audienceType={audienceType}
                  groups={groups}
                  linkPresets={linkPresets}
                  isLoadingPreset={isLoadingPreset}
                  onPresetChange={handlePresetChange}
                  brandKits={brandKits}
                  tagOptions={tagOptions}
                  onCreateTag={handleCreateTag}
                />

                {fileRequestMode ? (
                  <FileRequestFields
                    destination={fileRequestDestination}
                    isBusy={isBusy}
                    hideTitle={isMinimalView}
                    folderUpload={fileRequestFolderUpload}
                    onFolderUploadChange={setFileRequestFolderUpload}
                    effectiveUpdateMode={effectiveUpdateMode}
                    onUpdateModeChange={fileRequestManage.setUpdateMode}
                    effectiveDeleteEnabled={effectiveDeleteEnabled}
                    onDeleteEnabledChange={fileRequestManage.setDeleteEnabled}
                    managedUploadsLock={managedUploadsLock}
                    manageToggle={manageToggle}
                  />
                ) : null}

                <CreateLinkGroups
                  isMinimalView={isMinimalView}
                  fileRequestMode={fileRequestMode}
                  dataRoomId={dataRoomId}
                  isEditing={mode === "edit"}
                  metaMode={mode as "create" | "edit"}
                  organizationSlug={organizationSlug}
                  organizationId={organizationId}
                  agreements={allAgreements}
                  watermarkConfigs={watermarkConfigs}
                  documentType={documentType}
                  uploadingMetaImage={uploadingMetaImage}
                  uploadingMetaFavicon={uploadingMetaFavicon}
                  onUploadStateChange={(field, uploading) => {
                    if (field === "metaImage") {
                      setUploadingMetaImage(uploading);
                    } else {
                      setUploadingMetaFavicon(uploading);
                    }
                  }}
                  linkContext={linkContext}
                  emailProtectedLocked={emailProtectedLocked}
                  emailAuthLocked={emailAuthLocked}
                  isBusy={isBusy}
                  scope="access"
                  locks={{
                    notify: notifyLock,
                    emailAuthenticated: emailAuthenticatedLock,
                    secure: secureLock,
                    screenFencing: screenFencingLock,
                    search: searchLock,
                    nda: ndaLock,
                    index: indexLock,
                  }}
                />

                {!fileRequestMode && dataRoomId ? (
                  <LinkDataroomFields
                    control={form.control}
                    hideTitle={isMinimalView}
                    effectiveViewerUpload={effectiveViewerUpload}
                    isBusy={isBusy}
                    collectToggle={collectToggle}
                    onViewerUploadChange={handleViewerUploadChange}
                    viewerUploadFolder={viewerUploadFolder}
                    onViewerUploadFolderChange={setViewerUploadFolder}
                    viewerFolders={viewerFolders}
                    collectLocked={collectLock.locked}
                    fileRequestFolderUpload={fileRequestFolderUpload}
                    onFolderUploadChange={setFileRequestFolderUpload}
                    effectiveUpdateMode={effectiveUpdateMode}
                    onUpdateModeChange={fileRequestManage.setUpdateMode}
                    effectiveDeleteEnabled={effectiveDeleteEnabled}
                    onDeleteEnabledChange={fileRequestManage.setDeleteEnabled}
                    managedUploadsLock={managedUploadsLock}
                    manageToggle={manageToggle}
                    sectionOptions={sectionOptions}
                    totalSections={totalSections}
                    boardSectionIds={boardSectionIds}
                    onBoardSectionIdsChange={setBoardSectionIds}
                    onCreateSection={createSection}
                    sectionsLoading={sectionsLoading}
                    sectionsError={sectionsError}
                  />
                ) : null}

                <CreateLinkGroups
                  isMinimalView={isMinimalView}
                  fileRequestMode={fileRequestMode}
                  dataRoomId={dataRoomId}
                  isEditing={mode === "edit"}
                  metaMode={mode as "create" | "edit"}
                  organizationSlug={organizationSlug}
                  organizationId={organizationId}
                  agreements={allAgreements}
                  watermarkConfigs={watermarkConfigs}
                  documentType={documentType}
                  uploadingMetaImage={uploadingMetaImage}
                  uploadingMetaFavicon={uploadingMetaFavicon}
                  onUploadStateChange={(field, uploading) => {
                    if (field === "metaImage") {
                      setUploadingMetaImage(uploading);
                    } else {
                      setUploadingMetaFavicon(uploading);
                    }
                  }}
                  linkContext={linkContext}
                  emailProtectedLocked={emailProtectedLocked}
                  emailAuthLocked={emailAuthLocked}
                  isBusy={isBusy}
                  scope="settings"
                  locks={{
                    notify: notifyLock,
                    emailAuthenticated: emailAuthenticatedLock,
                    secure: secureLock,
                    screenFencing: screenFencingLock,
                    search: searchLock,
                    nda: ndaLock,
                    index: indexLock,
                  }}
                />
              </SheetBody>

              <SheetFooter>
                <SheetFooterSplit
                  start={
                    <>
                      {!fileRequestMode &&
                        dataRoomId &&
                        (linkId || createdLinkId) && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={openPermissionsSidebar}
                            disabled={isBusy}
                            icon={<Settings className="h-4 w-4" />}
                            text={t`Permissions`}
                          />
                        )}
                      <Button
                        type="button"
                        variant="outline"
                        onClick={requestClose}
                        disabled={isBusy}
                        text={t`Cancel`}
                      />
                    </>
                  }
                  end={
                    <>
                      {mode !== "edit" && (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={isBusy || !advGate.dataReady}
                          loading={isPreviewPending}
                          onClick={() => {
                            handlePreview(form.getValues());
                          }}
                          icon={<Eye className="h-4 w-4" />}
                          text={t`Preview`}
                        />
                      )}
                      <Button
                        type="submit"
                        disabled={
                          isBusy ||
                          uploadingMetaImage ||
                          uploadingMetaFavicon ||
                          (mode === "edit" && isLinkDetailLoading) ||
                          (fileRequestMode &&
                            fileRequestDestination.needsDataRoom) ||
                          !advGate.dataReady
                        }
                        loading={
                          isSubmitPending ||
                          uploadingMetaImage ||
                          uploadingMetaFavicon ||
                          (mode === "edit" && isLinkDetailLoading)
                        }
                        text={
                          uploadingMetaImage || uploadingMetaFavicon
                            ? t`Uploading images...`
                            : isSubmitPending
                              ? mode === "edit"
                                ? t`Updating`
                                : t`Creating`
                              : mode === "edit" && isLinkDetailLoading
                                ? t`Preparing editor…`
                                : mode === "edit"
                                  ? t`Update link`
                                  : fileRequestMode
                                    ? mode === "duplicate"
                                      ? t`Duplicate collect link`
                                      : t`Create collect link`
                                    : t`Create link`
                        }
                      />
                    </>
                  }
                />
              </SheetFooter>
            </form>
          </Form>
        </ResizableSheetContent>

        {!fileRequestMode && dataRoomId && (linkId || createdLinkId) ? (
          <LinkPermissionsSheet
            isOpen={showPermissionsSidebar}
            showCloseDialog={confirmPermsClose}
            onOpenChange={handlePermissionsOpenChange}
            onCloseDialogOpenChange={setConfirmPermsClose}
            onDiscard={discardPermissionsAndClose}
            onCancelCloseDialog={() => setConfirmPermsClose(false)}
            guardDismiss={guardPermissionsDismiss}
            linkId={linkId || createdLinkId || ""}
            dataRoomId={dataRoomId}
            organizationSlug={organizationSlug}
            organizationId={organizationId}
            onPendingChangesChange={setHasPendingPermChanges}
            onSaved={() => {
              setHasPendingPermChanges(false);
              setShowPermissionsSidebar(false);
              if (createdLinkId) {
                onSuccess?.();
              }
              closeSheet();
            }}
          />
        ) : null}
      </Sheet>

      {resolvedInvite && !sendInvitationOpen ? (
        <LinkCreatedCard
          open
          url={resolveLinkUrl(resolvedInvite)}
          linkId={resolvedInvite.id}
          organizationId={organizationId}
          kind={toInviteContext(resolvedInvite.linkType)}
          linkName={resolvedInvite.name}
          inviteLocked={advGate.locked}
          onSendEmail={() =>
            advGate.guard(() => setSendInvitationOpen(true), "emailInvites")
          }
          onClose={clearPostCreateInviteLink}
        />
      ) : null}

      {resolvedInvite ? (
        <SendInviteDialog
          open={sendInvitationOpen}
          onOpenChange={(open) => {
            setSendInvitationOpen(open);
            if (!open) clearPostCreateInviteLink();
          }}
          link={resolvedInvite}
          organizationId={organizationId}
          organizationName={organization?.name ?? organizationSlug}
          organizationSlug={organizationSlug}
          onSuccess={() => {
            setSendInvitationOpen(false);
            clearPostCreateInviteLink();
          }}
        />
      ) : null}
      {shared == null ? owned.LimitDialog : null}
      {TagLimitDialog}
    </>
  );
}
