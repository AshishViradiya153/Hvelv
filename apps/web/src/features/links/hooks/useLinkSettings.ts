"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { asLinkId, asOrganizationId } from "@hvelv/shared/lib/ids";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { clampLinkFeatures, useAdvancedGate } from "@/features/billing";
import {
  useAgreementsPicker,
  useAgreementsWithIncluded,
} from "@/features/content";
import type { LinkPage } from "@/features/content/server";
import { useWatermarkOptions } from "@/features/documents";
import { useFormChangeDetection } from "@/features/links/components/hooks/useFormChangeDetection";
import { useLinkSectionAttachment } from "@/features/links/components/hooks/useLinkSections";
import { createLinkSchema } from "@/features/links/components/schemas/CreateLinkSheet.schema";
import {
  applyLinkFormValues,
  buildDefaultValues,
  preserveTypedLinkName,
  type LinkValues,
} from "@/features/links/components/types/CreateLinkSheet.defaults";
import { storedLinkSettingsValues } from "@/features/links/components/utils/storedLinkSettings";
import useLinkPresets from "@/features/links/hooks/useLinkPresets";
import { buildCreateLinkParams } from "@/features/links/shared/core/buildCreateLinkParams.ts";
import { getLinkCreateContext } from "@/features/links/shared/core/linkCreateContext.ts";
import { useBrandKits, useOrgIdentity } from "@/features/organization";
import { isDataroomViewerUpload } from "@/features/sharing";
import { pickDefaultBrandKitId } from "@/features/viewer";
import { createOrUpdateLink, getLink } from "@/lib/actions/link";
import { getLinkPreset } from "@/lib/actions/linkPreset";
import { LINK_TYPE } from "@/lib/constants/linkTypes";
import { apiQueryOptions } from "@/lib/query/options";

type LinkSettingsDetail = NonNullable<
  Extract<Awaited<ReturnType<typeof getLink>>, { success: true }>["data"]
>;

interface LinkSettingsOptions {
  link: LinkPage;
  organizationSlug: string;
  refresh: () => Promise<void>;
}

interface LinkExtras {
  viewerUploadEnabled: boolean;
  viewerUploadFolder: string | null;
  fileRequestFolderUpload: boolean;
  managePermissions: string[];
  boardSectionIds: string[];
}

interface LinkFileRequestDestination {
  fileRequestNodeId: string | null;
  fileRequestDataRoomId: string | null;
  fileRequestDataRoomNodeId: string | null;
}

export function useLinkSettings({
  link,
  organizationSlug,
  refresh,
}: LinkSettingsOptions) {
  const { t, i18n } = useLingui();
  const translate = useMemo(() => msgTr(i18n), [i18n]);
  const { organization } = useOrgIdentity();
  const organizationId = organization?.id ?? "";

  const advGate = useAdvancedGate(organizationSlug, "emailInvites", true);
  const queryClient = useQueryClient();
  const { agreements: baseAgreements } = useAgreementsPicker(
    organizationSlug,
    true,
  );

  const watermarkConfigs = useWatermarkOptions(
    organizationSlug,
    organizationId || undefined,
  );

  const [isSaving, startSaving] = useTransition();
  const loadedValuesRef = useRef<LinkValues | null>(null);
  const loadedExtrasRef = useRef<LinkExtras | null>(null);
  const loadedDestinationRef = useRef<LinkFileRequestDestination | null>(null);

  const [viewerUploadEnabled, setViewerUploadEnabled] = useState(false);
  const [viewerUploadFolder, setViewerUploadFolder] = useState<string | null>(
    null,
  );
  const [fileRequestFolderUpload, setFileRequestFolderUpload] = useState(false);
  const [managePermissions, setManagePermissions] = useState<string[]>([]);

  const fileRequestMode = link.linkType === LINK_TYPE.FILE_REQUEST_LINK;
  const isDataroomLink = link.linkType === LINK_TYPE.DATAROOM_LINK;
  const dataRoomId = link.dataRoomId ?? undefined;
  const documentId = link.documentId ?? undefined;
  const documentType = link.document?.type ?? null;
  const documentDownloadOnly = link.document?.downloadOnly ?? false;

  const {
    options: sectionOptions,
    totalSections,
    loaded: sectionsLoaded,
    loadError: sectionsError,
    sectionIds: boardSectionIds,
    setSectionIds: setBoardSectionIds,
    createSection,
    reset: resetBoardSection,
    hydrate: hydrateBoardSection,
  } = useLinkSectionAttachment({
    dataRoomId,
    organizationId,
    enabled: isDataroomLink && Boolean(dataRoomId),
  });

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

  const hideWatermarkFields = linkContext.isNotion || linkContext.isMedia;

  const linkSchema = useMemo(
    () => createLinkSchema(translate, { keepExistingPassword: true }),
    [translate],
  );

  const form = useForm<LinkValues>({
    resolver: zodResolver(linkSchema),
    defaultValues: buildDefaultValues(
      documentDownloadOnly,
      undefined,
      undefined,
      fileRequestMode,
    ),
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });

  const [selectedAgreementId, setSelectedAgreementId] = useState<
    string | undefined
  >(undefined);

  const { agreements, isPendingIncluded: agreementsLoading } =
    useAgreementsWithIncluded({
      organizationSlug,
      baseAgreements,
      includeAgreementIds: selectedAgreementId
        ? [selectedAgreementId]
        : undefined,
      enabled: !!selectedAgreementId,
    });

  const [watchedAgreementEnabled, watchedAgreementId] = form.watch([
    "enableAgreement",
    "agreementId",
  ]);
  const showAgreementIssue =
    !agreementsLoading &&
    watchedAgreementEnabled &&
    watchedAgreementId &&
    !agreements.some((agreement) => agreement.id === watchedAgreementId);

  const notifyLock = advGate.feature("linkNotify");
  const emailAuthenticatedLock = advGate.feature("emailAuthenticated");
  const secureLock = advGate.feature("linkSecure");
  const screenFencingLock = advGate.feature("screenFencing");
  const ndaLock = advGate.feature("oneClickNda");
  const indexLock = advGate.feature("indexFile");
  const searchLock = advGate.feature("documentSearch");
  const collectLock = advGate.feature("collect");

  const { linkPresets } = useLinkPresets({
    organizationSlug,
    organizationId: organizationId || undefined,
    enabled: Boolean(organizationId),
  });
  const { brandKits } = useBrandKits({
    organizationSlug,
    organizationId: organizationId || undefined,
    enabled: Boolean(organizationId),
  });
  const [isApplyingPreset, setIsApplyingPreset] = useState(false);

  const isDataroomUpload = isDataroomViewerUpload({
    linkType: link.linkType,
    viewerUploadEnabled,
  });
  const hasSection = boardSectionIds.length > 0;
  const isEmailAuthLocked = fileRequestMode || isDataroomUpload || hasSection;
  const isEmailProtectedLocked =
    link.audienceType === "GROUP" ||
    fileRequestMode ||
    isDataroomUpload ||
    hasSection;

  useEffect(() => {
    if (isEmailProtectedLocked) {
      form.setValue("emailProtected", true, { shouldValidate: false });
    }
    if (isEmailAuthLocked) {
      form.setValue("emailAuthenticated", true, { shouldValidate: false });
    }
  }, [isEmailProtectedLocked, isEmailAuthLocked, form]);

  const clampOptions = useMemo(
    () => ({ dataroomLink: isDataroomLink }),
    [isDataroomLink],
  );

  const getExtraValues = useCallback(
    () => ({
      fileRequestMode,
      audienceType: link.audienceType as "GENERAL" | "GROUP" | "TEAM",
      viewerUploadEnabled,
      ...(fileRequestMode ? {} : { boardSectionIds }),
      fileRequestFolderUpload,
      managePermissions,
      viewerUploadFolder,
    }),
    [
      fileRequestMode,
      link.audienceType,
      viewerUploadEnabled,
      boardSectionIds,
      fileRequestFolderUpload,
      managePermissions,
      viewerUploadFolder,
    ],
  );

  const { hasChanges, updateInitialValues, resetInitialValues } =
    useFormChangeDetection({
      form,
      isOpen: true,
      getExtraValues,
    });

  // RHF inputs are uncontrolled; useWatch re-renders on edits (value unused).
  useWatch({ control: form.control });
  const isDirty = hasChanges();

  // /api-prefixed so invalidateOrgLinks' tree predicate can match it.
  const detailKey = orgDataKey(
    `/api/v1/links/${link.id}`,
    organizationSlug,
    organizationId || undefined,
  );
  const linkQuery = useQuery({
    ...apiQueryOptions(detailKey, "links/detail", async () => {
      const result = await getLink({
        linkId: asLinkId(link.id),
        organizationId: asOrganizationId(organizationId),
      });
      if (!result.success || !result.data) {
        throw new Error(t`Failed to load link settings.`);
      }
      return result.data;
    }),
    enabled: Boolean(organizationId),
    // Settings are edited locally after load; background refetches must
    // not reset the form under the user.
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const isLoading = linkQuery.isPending;

  const hydrateFromLink = useCallback(
    (linkDetails: LinkSettingsDetail) => {
      const values = clampLinkFeatures(
        {
          name: linkDetails.name || "",
          description: linkDetails.description || "",
          presetId: "",
          tagIds: linkDetails.tagIds,
          ...storedLinkSettingsValues(linkDetails, linkContext),
          groupId: linkDetails.groupId || undefined,
          domainId: linkDetails.domainId || undefined,
          key: linkDetails.key || undefined,
          brandKitId: linkDetails.brandKitId || "",
          viewOrientation: "HORIZONTAL",
        },
        advGate.isLocked,
        clampOptions,
      ) as LinkValues;

      loadedValuesRef.current = values;
      form.reset(values);

      if (fileRequestMode) {
        setFileRequestFolderUpload(linkDetails.viewerFolderUploadEnabled);
        setManagePermissions(linkDetails.viewerManagePermissions);
        resetBoardSection();
      }
      if (isDataroomLink && dataRoomId) {
        setViewerUploadEnabled(linkDetails.viewerUploadEnabled);
        setViewerUploadFolder(linkDetails.fileRequestDataRoomNodeId ?? null);
        setFileRequestFolderUpload(linkDetails.viewerFolderUploadEnabled);
        setManagePermissions(linkDetails.viewerManagePermissions);
        hydrateBoardSection(linkDetails.boardSectionIds);
      }

      loadedDestinationRef.current = fileRequestMode
        ? {
            fileRequestNodeId: linkDetails.fileRequestNodeId ?? null,
            fileRequestDataRoomId: linkDetails.dataRoomId ?? null,
            fileRequestDataRoomNodeId:
              linkDetails.fileRequestDataRoomNodeId ?? null,
          }
        : null;
      loadedExtrasRef.current = {
        viewerUploadEnabled: isDataroomLink
          ? linkDetails.viewerUploadEnabled
          : false,
        viewerUploadFolder: isDataroomLink
          ? (linkDetails.fileRequestDataRoomNodeId ?? null)
          : null,
        fileRequestFolderUpload: linkDetails.viewerFolderUploadEnabled,
        managePermissions: linkDetails.viewerManagePermissions,
        boardSectionIds: isDataroomLink ? linkDetails.boardSectionIds : [],
      };

      if (linkDetails.agreementId) {
        setSelectedAgreementId(linkDetails.agreementId);
      }
    },
    [
      form,
      fileRequestMode,
      isDataroomLink,
      dataRoomId,
      linkContext,
      advGate.isLocked,
      clampOptions,
      resetBoardSection,
      hydrateBoardSection,
    ],
  );

  const hydrateRef = useRef(hydrateFromLink);
  useEffect(() => {
    hydrateRef.current = hydrateFromLink;
  }, [hydrateFromLink]);
  // Hydrate once per fresh server snapshot (dataUpdatedAt), not per render.
  const hydratedAtRef = useRef(0);
  useEffect(() => {
    if (!linkQuery.data || hydratedAtRef.current === linkQuery.dataUpdatedAt)
      return;
    hydratedAtRef.current = linkQuery.dataUpdatedAt;
    // Never reset the form under in-progress edits (e.g. a reconnect
    // refetch): the user's dirty state wins over the fresh snapshot.
    if (form.formState.isDirty) return;
    hydrateRef.current(linkQuery.data);
  }, [linkQuery.data, linkQuery.dataUpdatedAt, form]);

  const shownLoadErrorRef = useRef<unknown>(null);
  useEffect(() => {
    if (linkQuery.error && shownLoadErrorRef.current !== linkQuery.error) {
      shownLoadErrorRef.current = linkQuery.error;
      toast.error(t`Failed to load link settings.`);
    }
  }, [linkQuery.error, t]);

  // Snapshot once per load; per-toggle identity changes marked real edits
  // clean.
  const snapshotReadyRef = useRef(false);
  useEffect(() => {
    if (isLoading) {
      snapshotReadyRef.current = false;
      return;
    }
    if (snapshotReadyRef.current) return;
    snapshotReadyRef.current = true;
    updateInitialValues();
  }, [isLoading, updateInitialValues]);

  const handleSave = useCallback(
    (data: LinkValues) => {
      if (!organizationId) return;

      const audienceType = link.audienceType as "GENERAL" | "GROUP" | "TEAM";

      startSaving(async () => {
        try {
          const result = await createOrUpdateLink(
            buildCreateLinkParams({
              values: clampLinkFeatures<LinkValues>(
                data,
                advGate.isLocked,
                clampOptions,
              ),
              mode: "edit",
              linkId: link.id,
              documentId,
              dataRoomId,
              organizationId,
              audienceType,
              documentType,
              documentDownloadOnly,
              fileRequestMode,
              fileRequestFolderUpload,
              managePermissions,
              viewerUpload: viewerUploadEnabled,
              viewerUploadFolder: viewerUploadFolder ?? undefined,
              ...(fileRequestMode && loadedDestinationRef.current
                ? {
                    fileRequestTarget: loadedDestinationRef.current,
                  }
                : {}),
              ...(fileRequestMode ? {} : { boardSectionIds }),
            }),
          );

          if (result.success) {
            loadedValuesRef.current = form.getValues();
            loadedExtrasRef.current = {
              viewerUploadEnabled,
              viewerUploadFolder,
              fileRequestFolderUpload,
              managePermissions,
              boardSectionIds,
            };
            toast.success(t`Settings saved`);
            // Part of the save did not apply (e.g. the image upload failed).
            if (result.warning) {
              toast.warning(result.warning);
            }
            // Refresh the detail cache so a remount sees saved values
            // (hydration guard leaves the just-saved form untouched).
            await queryClient.invalidateQueries({
              queryKey: [detailKey],
            });
            await refresh();
            resetInitialValues();
            updateInitialValues();
          } else {
            toast.error(result.error || t`Failed to save settings`);
          }
        } catch {
          toast.error(t`Failed to save settings`);
        }
      });
    },
    [
      organizationId,
      link.id,
      link.audienceType,
      documentId,
      dataRoomId,
      documentType,
      documentDownloadOnly,
      fileRequestMode,
      advGate.isLocked,
      clampOptions,
      form,
      refresh,
      resetInitialValues,
      updateInitialValues,
      fileRequestFolderUpload,
      managePermissions,
      viewerUploadEnabled,
      viewerUploadFolder,
      boardSectionIds,
      t,
      detailKey,
      queryClient,
    ],
  );

  const handleDiscard = useCallback(() => {
    if (loadedValuesRef.current) {
      form.reset(loadedValuesRef.current);
    }
    const extras = loadedExtrasRef.current;
    if (!extras) return;
    setViewerUploadEnabled(extras.viewerUploadEnabled);
    setViewerUploadFolder(extras.viewerUploadFolder);
    setFileRequestFolderUpload(extras.fileRequestFolderUpload);
    setManagePermissions(extras.managePermissions);
    setBoardSectionIds(extras.boardSectionIds);
  }, [form, setBoardSectionIds]);

  const handleApplyPreset = useCallback(
    async (presetId: string | undefined) => {
      if (!presetId || !organizationId || isApplyingPreset) return;
      setIsApplyingPreset(true);
      try {
        const result = await getLinkPreset({
          linkPresetId: presetId,
          organizationId,
        });
        if (!result.success || !result.data) {
          toast.error(t`Failed to load preset`);
          return;
        }
        const preset = result.data;
        const current = form.getValues();
        const merged = clampLinkFeatures(
          {
            ...current,
            name: preserveTypedLinkName(current.name),
            key: current.key,
            domainId: current.domainId,
            groupId: current.groupId,
            tagIds: current.tagIds?.length ? current.tagIds : preset.tagIds,
            viewOrientation: current.viewOrientation,
            presetId: "",
            ...storedLinkSettingsValues(preset, linkContext),
            enableEmbed: current.enableEmbed,
            brandKitId:
              preset.brandKitId?.trim() || pickDefaultBrandKitId(brandKits),
          },
          advGate.isLocked,
          clampOptions,
        );

        applyLinkFormValues(form, merged);
        if (isDataroomLink) {
          setViewerUploadEnabled(
            collectLock.locked ? false : (preset.viewerUploadEnabled ?? false),
          );
          // Presets carry no section attachments: keep current sections.
        }
        setSelectedAgreementId(preset.agreementId || undefined);
      } catch {
        toast.error(t`Failed to load preset`);
      } finally {
        setIsApplyingPreset(false);
      }
    },
    [
      organizationId,
      isApplyingPreset,
      form,
      linkContext,
      brandKits,
      advGate.isLocked,
      clampOptions,
      isDataroomLink,
      t,
      collectLock.locked,
    ],
  );

  return {
    form,
    isLoading,
    isSaving,
    isApplyingPreset,
    isDirty,
    linkPresets,
    brandKits,
    agreements,
    watermarkConfigs,
    showAgreementIssue,
    locks: {
      notify: notifyLock,
      emailAuthenticated: emailAuthenticatedLock,
      secure: secureLock,
      screenFencing: screenFencingLock,
      nda: ndaLock,
      index: indexLock,
      search: searchLock,
    },
    linkContext,
    hideWatermarkFields,
    fileRequestMode,
    isDataroomLink,
    dataRoomId,
    documentType,
    organizationId,
    viewerUploadEnabled,
    setViewerUploadEnabled,
    sectionOptions,
    totalSections,
    sectionsLoaded,
    sectionsError,
    boardSectionIds,
    setBoardSectionIds,
    createSection,
    isEmailProtectedLocked,
    isEmailAuthLocked,
    handleSave,
    handleDiscard,
    handleApplyPreset,
  };
}
