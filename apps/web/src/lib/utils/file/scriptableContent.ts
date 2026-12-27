import {
  getMimeFromExtension,
  isScriptableMime,
} from "@/lib/constants/fileTypes";
import { getFileExtension } from "@/lib/utils/file/fileHelpers";

/** One scriptable-content policy for every serving path. */
export function isScriptableContent(input: {
  mime?: string | null | undefined;
  fileName?: string | null | undefined;
}): boolean {
  if (isScriptableMime(input.mime)) return true;
  const extension = getFileExtension(input.fileName ?? "");
  return isScriptableMime(extension ? getMimeFromExtension(extension) : null);
}
