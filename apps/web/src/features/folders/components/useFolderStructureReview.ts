import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  validateFolderTree,
  type FolderLimits,
  type FolderNode,
} from "@/features/folders/shared/paths/folderStructure.ts";

export function useFolderStructureReview(
  structure: FolderNode | null,
  limits: FolderLimits,
) {
  const { i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  return useMemo(() => {
    if (!structure) {
      return {
        folderCount: 0,
        sectionCount: 0,
        maxDepth: 0,
        errors: [] as string[],
      };
    }
    return validateFolderTree(structure, tr, limits);
  }, [structure, limits, tr]);
}
