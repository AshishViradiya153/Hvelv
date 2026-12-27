import { useCallback, useMemo, useRef, useState } from "react";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { asDataroomId, asOrganizationId } from "@hvelv/shared/lib/ids";

import { useActiveTagId } from "@/features/content";
import { useFolderStructureCreate } from "@/features/folders/components/useFolderStructureCreate";
import { useFolderStructureReview } from "@/features/folders/components/useFolderStructureReview";
import {
  IMPORT_LIMITS,
  type FolderNode,
} from "@/features/folders/shared/paths/folderStructure.ts";
import {
  downloadImportTemplate,
  parseImportFile,
} from "@/features/folders/shared/paths/readFolderImport.ts";
import { useOrganization } from "@/features/organization";
import { importFolders } from "@/lib/actions/importFolders";
import type { ContentFilter } from "@/lib/constants";

export type Phase = "upload" | "review" | "creating";

export interface ImportFolderTabOptions {
  organizationSlug: string;
  parentFolderId?: string | null | undefined;
  activeFilter?: ContentFilter | undefined;
  dataRoomId?: string | undefined;
  intoSectionId?: string | null | undefined;
  space?: "library" | "personal" | undefined;
  onClose: () => void;
  onSuccess?: (() => void | Promise<void>) | undefined;
}

export function useImportFolderTab({
  organizationSlug,
  parentFolderId = null,
  activeFilter = "organization",
  dataRoomId,
  intoSectionId,
  space = "library",
  onClose,
  onSuccess,
}: ImportFolderTabOptions) {
  const { i18n, t } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const { organization } = useOrganization({ organizationSlug });
  const organizationId = organization?.id ?? "";
  const inputRef = useRef<HTMLInputElement>(null);

  const [phase, setPhase] = useState<Phase>("upload");
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [structure, setStructure] = useState<FolderNode | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);

  const tagId = useActiveTagId();

  const review = useFolderStructureReview(structure, IMPORT_LIMITS);

  const folderCount = review.folderCount;
  const sectionCount = review.sectionCount;
  const maxDepth = review.maxDepth;
  const reviewErrors = review.errors;

  const createStructure = useCallback(
    (nextStructure: FolderNode, idempotencyKey: string) =>
      importFolders({
        organizationId: asOrganizationId(organizationId),
        structure: nextStructure,
        parentFolderId,
        activeFilter,
        dataRoomId: dataRoomId ? asDataroomId(dataRoomId) : null,
        tagId,
        intoSectionId: intoSectionId ?? null,
        space,
        idempotencyKey,
      }),
    [
      organizationId,
      parentFolderId,
      activeFilter,
      dataRoomId,
      tagId,
      intoSectionId,
      space,
    ],
  );

  const {
    pending,
    submitError,
    clearSubmitError,
    onStructureChange,
    onCreate,
  } = useFolderStructureCreate({
    structure,
    folderCount,
    sectionCount,
    reviewErrors,
    setStructure,
    setPhase,
    create: createStructure,
    onSuccess,
    onClose,
  });

  const reset = useCallback(() => {
    setPhase("upload");
    setFileName(null);
    setStructure(null);
    setErrors([]);
    setWarnings([]);
    clearSubmitError();
    setParsing(false);
    if (inputRef.current) inputRef.current.value = "";
  }, [clearSubmitError]);

  const onParse = useCallback(
    async (file: File) => {
      setParsing(true);
      setErrors([]);
      setWarnings([]);
      clearSubmitError();
      setFileName(file.name);

      try {
        const result = await parseImportFile(file, tr);
        setWarnings(result.warnings);

        if (result.errors.length > 0) {
          setStructure(null);
          setErrors(result.errors);
          setPhase("upload");
          return;
        }

        setStructure(result.structure);
        setErrors([]);
        setPhase("review");
      } catch (error) {
        setStructure(null);
        setErrors([
          error instanceof Error
            ? error.message
            : t`Failed to read spreadsheet`,
        ]);
        setPhase("upload");
      } finally {
        setParsing(false);
      }
    },
    [t, tr, clearSubmitError],
  );

  const onFile = useCallback(
    (file: File | undefined | null) => {
      if (!file || parsing) return;
      void onParse(file);
    },
    [onParse, parsing],
  );

  const onDownloadTemplate = useCallback(() => {
    void downloadImportTemplate(tr).catch(() => {
      toast.error(t`Failed to download template`);
    });
  }, [t, tr]);

  return {
    phase,
    dragging,
    setDragging,
    parsing,
    fileName,
    structure,
    onStructureChange,
    errors,
    warnings,
    submitError,
    pending,
    folderCount,
    maxDepth,
    reviewErrors,
    sectionCount,
    createLabel:
      sectionCount > 0 && folderCount > 0
        ? t`Create ${plural(sectionCount, { one: "# section", other: "# sections" })} and ${plural(folderCount, { one: "# folder", other: "# folders" })}`
        : sectionCount > 0
          ? t`Create ${plural(sectionCount, { one: "# section", other: "# sections" })}`
          : t`Create ${plural(folderCount, { one: "# folder", other: "# folders" })}`,
    maxFolders: IMPORT_LIMITS.maxCount,
    inputRef,
    onFile,
    onDownloadTemplate,
    reset,
    onCreate,
  };
}
