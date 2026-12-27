"use client";

interface ScreenFencingSettings {
  band: number;
  touchBand: number;
  idleMs: number;
}

export const DEFAULT_FENCING_SETTINGS: ScreenFencingSettings = {
  band: 90,
  touchBand: 130,
  idleMs: 5000,
};

const FENCEABLE_FILE_TYPES = new Set(["pdf", "image", "sheet", "notion"]);

/** Two veils = two offset bands, leaving only their overlap readable, so
 *  DocumentViewer stands down. */
const SELF_FENCING_VIEWER_KINDS = new Set(["sheet", "notion"]);

export function isEligibleFileType(
  fileType: string | null | undefined,
): boolean {
  return FENCEABLE_FILE_TYPES.has(fileType?.trim().toLowerCase() ?? "");
}

export function viewerOwnsFenceSurface(
  viewerKind: string | null | undefined,
): boolean {
  return SELF_FENCING_VIEWER_KINDS.has(viewerKind ?? "");
}
