import {
  useCallback,
  useRef,
  useState,
  useTransition,
  type Dispatch,
  type SetStateAction,
} from "react";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { ActionOutcome } from "@/features/auth/server";
import type { FolderNode } from "@/features/folders/shared/paths/folderStructure.ts";

interface FolderCreateOptions {
  structure: FolderNode | null;
  folderCount: number;
  sectionCount?: number | undefined;
  reviewErrors: string[];
  setStructure: Dispatch<SetStateAction<FolderNode | null>>;
  setPhase: (phase: "review" | "creating") => void;
  create: (
    structure: FolderNode,
    idempotencyKey: string,
  ) => Promise<
    ActionOutcome<{
      createdCount: number;
      createdSectionCount: number;
      rootFolderIds: string[];
    }>
  >;
  onSuccess?: (() => void | Promise<void>) | undefined;
  onClose: () => void;
}

export function useFolderStructureCreate({
  structure,
  folderCount,
  sectionCount = 0,
  reviewErrors,
  setStructure,
  setPhase,
  create,
  onSuccess,
  onClose,
}: FolderCreateOptions) {
  const { t } = useLingui();
  const [pending, startTransition] = useTransition();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  // Stable per review payload: a lost response retries with the same key so
  // the server replays the stored outcome instead of duplicating the tree.
  const submitKeyRef = useRef<{ sig: string; key: string } | null>(null);

  const clearSubmitError = useCallback(() => setSubmitError(null), []);

  const onStructureChange = useCallback(
    (next: FolderNode) => {
      setStructure(next);
      setSubmitError(null);
    },
    [setStructure],
  );

  const onCreate = useCallback(() => {
    if (
      !structure ||
      folderCount + sectionCount === 0 ||
      reviewErrors.length > 0 ||
      inFlightRef.current
    ) {
      return;
    }

    inFlightRef.current = true;
    setSubmitError(null);
    setPhase("creating");
    startTransition(async () => {
      try {
        const sig = JSON.stringify(structure);
        if (submitKeyRef.current?.sig !== sig) {
          submitKeyRef.current = { sig, key: crypto.randomUUID() };
        }
        const result = await create(structure, submitKeyRef.current.key);

        if (!result.success) {
          setSubmitError(result.error);
          setPhase("review");
          return;
        }

        await onSuccess?.();
        const createdCount = result.data.createdCount;
        const createdSectionCount = result.data.createdSectionCount;
        if (createdSectionCount > 0 && createdCount > 0) {
          toast.success(
            t`Created ${plural(createdSectionCount, { one: "# section", other: "# sections" })} and ${plural(createdCount, { one: "# folder", other: "# folders" })}`,
          );
        } else if (createdSectionCount > 0) {
          toast.success(
            t`Created ${plural(createdSectionCount, { one: "# section", other: "# sections" })}`,
          );
        } else {
          toast.success(t`Created ${createdCount} folders`);
        }
        onClose();
      } catch (error) {
        setSubmitError(
          error instanceof Error ? error.message : t`Failed to create folders`,
        );
        setPhase("review");
      } finally {
        inFlightRef.current = false;
      }
    });
  }, [
    structure,
    folderCount,
    sectionCount,
    reviewErrors,
    setPhase,
    create,
    onSuccess,
    onClose,
    t,
  ]);

  return {
    pending,
    submitError,
    clearSubmitError,
    onStructureChange,
    onCreate,
  };
}
