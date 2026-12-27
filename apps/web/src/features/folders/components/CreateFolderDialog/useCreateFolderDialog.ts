import { useCallback, useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { useForm, useWatch } from "react-hook-form";
import { useDebouncedCallback } from "use-debounce";
import * as z from "zod";

import { usePlanResourceGate } from "@/features/billing";
import { useActiveTagId } from "@/features/content";
import { useFolderTree } from "@/features/folders/components/manager";
import useOrgFolderCount from "@/features/folders/hooks/useOrgFolderCount";
import { useOrganization, useOrgIdentity } from "@/features/organization";
import { refreshFolders } from "@/lib/query/refreshFolders";

export type FolderValues = { name: string };
export type BulkFolderValues = { names: string };

interface DialogOptions {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?:
    | ((data?: { id: string; name: string; parentId: string | null }) => void)
    | undefined;
  organizationSlug: string;
  dataRoomId?: string | undefined;
  space?: "library" | "personal" | undefined;
}

export function useCreateFolderDialog({
  isOpen,
  onClose,
  onSuccess,
  organizationSlug,
  dataRoomId,
  space = "library",
}: DialogOptions) {
  const { t } = useLingui();
  const { organization } = useOrganization({ organizationSlug });
  const organizationId = organization?.id ?? "";
  const orgLimit = !dataRoomId;

  const { count: orgFolderCount, isPending: folderCountIsPending } =
    useOrgFolderCount({
      organizationSlug,
      organizationId,
      enabled: orgLimit && isOpen,
    });

  const { atCapacity, dataReady, recPlanKey } = usePlanResourceGate({
    organizationSlug,
    resource: "folders",
    count: orgFolderCount,
    countIsPending: folderCountIsPending,
    enabled: orgLimit && isOpen,
  });

  const singleFolderSchema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .min(1, t`Folder name is required`)
          .max(255, t`Name is too long`),
      }),
    [t],
  );
  const bulkFoldersSchema = useMemo(
    () =>
      z
        .object({
          names: z.string().min(1, t`At least one folder name is required`),
        })
        .refine(
          (data) => {
            const folderNames = data.names
              .split(",")
              .map((name) => name.trim())
              .filter((name) => name.length > 0);
            return folderNames.length > 0;
          },
          {
            error: t`At least one folder name is required`,
            path: ["names"],
          },
        ),
    [t],
  );

  const treeContext = useFolderTree();
  const { can } = useOrgIdentity();
  // The import action requires imports:run, except in personal space where it
  // is exempt like personal folder creation; don't offer a tab that 403s.
  const showImportTab = can("admin") || space === "personal";
  const [activeTab, setActiveTab] = useState<"single" | "bulk" | "import">(
    "single",
  );
  const [duplicateFolderNames, setDuplicateFolderNames] = useState<string[]>(
    [],
  );

  const activeTagIdFromQuery = useActiveTagId();
  const activeTagId = activeTagIdFromQuery ?? null;

  const singleForm = useForm<FolderValues>({
    resolver: zodResolver(singleFolderSchema),
    defaultValues: {
      name: "",
    },
  });

  const bulkForm = useForm<BulkFolderValues>({
    resolver: zodResolver(bulkFoldersSchema),
    defaultValues: {
      names: "",
    },
  });

  const bulkInputValue = useWatch({ control: bulkForm.control, name: "names" });

  const parseFolderNames = useCallback((input: string) => {
    const folderNames = input
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name.length > 0);

    const firstByLower = new Map<string, string>();
    const dupLowers = new Set<string>();

    for (const name of folderNames) {
      const lower = name.toLowerCase();
      if (firstByLower.has(lower)) {
        dupLowers.add(lower);
      } else {
        firstByLower.set(lower, name);
      }
    }

    if (dupLowers.size === 0) {
      return { folderNames, duplicates: [] as string[], valid: folderNames };
    }

    const duplicates: string[] = [];
    const seenDupExact = new Set<string>();
    for (const name of folderNames) {
      const lower = name.toLowerCase();
      if (!dupLowers.has(lower) || seenDupExact.has(name)) continue;
      seenDupExact.add(name);
      duplicates.push(name);
    }

    const valid = folderNames.filter(
      (name) => !dupLowers.has(name.toLowerCase()),
    );
    return { folderNames, duplicates, valid };
  }, []);

  const debouncedValidateDuplicates = useDebouncedCallback((input: string) => {
    if (!input.trim()) {
      setDuplicateFolderNames([]);
      return;
    }

    const { duplicates } = parseFolderNames(input);
    setDuplicateFolderNames(duplicates);
  }, 300);

  useEffect(() => {
    debouncedValidateDuplicates(bulkInputValue);
  }, [bulkInputValue, debouncedValidateDuplicates]);

  const bulkValidation = useMemo(() => {
    if (!bulkInputValue.trim()) {
      return {
        folderNames: [],
        duplicates: [],
        valid: [],
      };
    }
    return parseFolderNames(bulkInputValue);
  }, [bulkInputValue, parseFolderNames]);

  const handleSuccessWithMutate = useCallback(
    async (options?: {
      parentId?: string | null | undefined;
      createdFolder?:
        | {
            id: string;
            name: string;
            parentId: string | null;
          }
        | undefined;
    }) => {
      await refreshFolders({
        orgSlug: organizationSlug,
        isDataroom: Boolean(dataRoomId),
        roomId: dataRoomId,
        treeRef: treeContext?.treeRef,
        folderIds: options?.parentId != null ? [options.parentId] : undefined,
      });

      onSuccess?.(options?.createdFolder);
    },
    [dataRoomId, onSuccess, organizationSlug, treeContext?.treeRef],
  );

  const handleClose = useCallback(() => {
    singleForm.reset();
    bulkForm.reset();
    setDuplicateFolderNames([]);
    setActiveTab("single");
    onClose();
  }, [singleForm, bulkForm, onClose]);

  const handleTabChange = useCallback((value: string) => {
    setActiveTab(value as "single" | "bulk" | "import");
  }, []);

  const isWideTab = activeTab === "import";

  return {
    singleForm,
    bulkForm,
    parseFolderNames,
    activeTagId,
    organizationId,
    duplicateFolderNames,
    validFolderCount: bulkValidation.valid.length,
    orgLimit,
    dataReady,
    atCapacity,
    recPlanKey,
    showImportTab,
    activeTab,
    isWideTab,
    handleSuccessWithMutate,
    handleClose,
    handleTabChange,
  };
}
