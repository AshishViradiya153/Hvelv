import { isEligibleFileType } from "./settings";

interface ScreenFencingGateInput {
  enableScreenFencing: boolean;
  hasContent: boolean;
  downloadOnly?: boolean | undefined;
  fileType?: string | null | undefined;
}

export function shouldShowScreenFencing(
  input: ScreenFencingGateInput,
): boolean {
  if (!input.enableScreenFencing) return false;
  if (!input.hasContent) return false;
  if (input.downloadOnly) return false;
  return isEligibleFileType(input.fileType);
}

interface PageGridControlInput {
  fenceActive: boolean;
  hasMultiplePages: boolean;
}

/** Grid portals to body at z-50 above the veil; no overlay can cover it, so withhold control. */
export function shouldShowPageGridControl(
  input: PageGridControlInput,
): boolean {
  if (!input.hasMultiplePages) return false;
  return !input.fenceActive;
}
