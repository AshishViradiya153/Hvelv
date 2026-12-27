import { useCallback, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import type { UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import { createFolder, createFoldersBulk } from "@/lib/actions/folder";
import type { ContentFilter } from "@/lib/constants";
import { createFailed } from "@/lib/errors";
import {
  deletedRootUrl,
  folderHrefWithParams,
  roomUrlBySlug,
} from "@/lib/utils/routes/dataroomRoutes";
import {
  getOrgDocsRootUrl,
  getPersonalFolderUrl,
} from "@/lib/utils/routes/orgDocumentsRoutes";

import type { BulkFolderValues, FolderValues } from "./useCreateFolderDialog";

interface SubmitOptions {
  onClose: () => void;
  organizationSlug: string;
  organizationId: string;
  parentFolderId: string | null;
  activeFilter: ContentFilter;
  dataRoomId?: string | undefined;
  space?: "library" | "personal" | undefined;
  activeTagId: string | null;
  orgLimit: boolean;
  dataReady: boolean;
  singleForm: UseFormReturn<FolderValues>;
  bulkForm: UseFormReturn<BulkFolderValues>;
  parseFolderNames: (input: string) => {
    folderNames: string[];
    duplicates: string[];
    valid: string[];
  };
  handleSuccessWithMutate: (options?: {
    parentId?: string | null | undefined;
    createdFolder?:
      | {
          id: string;
          name: string;
          parentId: string | null;
        }
      | undefined;
  }) => Promise<void>;
  intoSectionId?: string | null | undefined;
}

export function useCreateFolderSubmit({
  onClose,
  organizationSlug,
  organizationId,
  parentFolderId,
  activeFilter,
  dataRoomId,
  space = "library",
  activeTagId,
  orgLimit,
  dataReady,
  singleForm,
  bulkForm,
  parseFolderNames,
  handleSuccessWithMutate,
  intoSectionId,
}: SubmitOptions) {
  const { t } = useLingui();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const handleSingleSubmit = useCallback(
    (data: FolderValues) => {
      if (orgLimit && !dataReady) {
        return;
      }

      startTransition(async () => {
        try {
          const result = await createFolder({
            organizationId,
            name: data.name,
            parentFolderId,
            activeFilter,
            dataRoomId: dataRoomId || null,
            space,
            tagId: activeTagId ?? undefined,
            intoSectionId,
          });

          if (!result.success) {
            singleForm.setError("name", {
              message: result.error || t`Failed to create folder`,
            });
            return;
          }

          singleForm.reset();
          await handleSuccessWithMutate({
            parentId: result.data.parentId,
            createdFolder: result.data,
          });

          const folderUrl = dataRoomId
            ? folderHrefWithParams(
                activeFilter === "deleted"
                  ? deletedRootUrl(organizationSlug, dataRoomId)
                  : roomUrlBySlug(organizationSlug, dataRoomId),
                result.data.id,
                searchParams,
              )
            : space === "personal"
              ? getPersonalFolderUrl(organizationSlug, result.data.id, {
                  inTrash: activeFilter === "deleted",
                })
              : folderHrefWithParams(
                  getOrgDocsRootUrl(organizationSlug, activeFilter),
                  result.data.id,
                  searchParams,
                );

          toast.success(t`Folder created successfully`, {
            action: {
              label: t`Open folder`,
              onClick: () => router.push(folderUrl),
            },
          });

          onClose();
        } catch (error) {
          console.error("Error creating folder:", error);
          singleForm.setError("name", {
            message:
              error instanceof Error
                ? error.message
                : t`Failed to create folder`,
          });
        }
      });
    },
    [
      orgLimit,
      dataReady,
      organizationId,
      parentFolderId,
      activeFilter,
      dataRoomId,
      space,
      activeTagId,
      singleForm,
      handleSuccessWithMutate,
      onClose,
      t,
      organizationSlug,
      searchParams,
      router,
      intoSectionId,
    ],
  );

  const handleBulkSubmit = useCallback(
    (data: BulkFolderValues) => {
      const { folderNames, duplicates, valid } = parseFolderNames(data.names);

      if (folderNames.length === 0) {
        bulkForm.setError("names", {
          message: t`At least one folder name is required`,
        });
        return;
      }

      if (duplicates.length > 0) {
        bulkForm.setError("names", {
          message: t`Duplicate folder names found. Please remove duplicates before creating folders.`,
        });
        return;
      }

      startTransition(async () => {
        try {
          const result = await createFoldersBulk({
            organizationId,
            names: valid,
            parentFolderId,
            activeFilter,
            dataRoomId: dataRoomId || null,
            space,
            tagId: activeTagId ?? undefined,
            intoSectionId,
          });

          if (!result.success) {
            bulkForm.setError("names", {
              message: result.error || t`Failed to create folders`,
            });
            return;
          }

          bulkForm.reset();
          await handleSuccessWithMutate();

          const { failed } = result.data;

          if (failed.length > 0) {
            const length = failed.length;
            toast.error(t(createFailed(`${length} folders`)));
          }

          onClose();
        } catch (error) {
          console.error("Error creating folders:", error);
          bulkForm.setError("names", {
            message:
              error instanceof Error
                ? error.message
                : t`Failed to create folders`,
          });
        }
      });
    },
    [
      parentFolderId,
      activeFilter,
      dataRoomId,
      space,
      activeTagId,
      bulkForm,
      handleSuccessWithMutate,
      onClose,
      parseFolderNames,
      t,
      organizationId,
      intoSectionId,
    ],
  );

  return { isPending, handleSingleSubmit, handleBulkSubmit };
}
