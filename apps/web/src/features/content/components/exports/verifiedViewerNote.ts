import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

const verifiedAndViewer = msg`This export has the verified and viewer filters applied.`;
const verifiedOnlyMsg = msg`This export has the verified filter applied.`;
const viewerOnlyMsg = msg`This export has the viewer filter applied.`;

export function verifiedViewerNote(
  translate: MsgTr,
  verifiedOnly: boolean,
  viewer: string | null | undefined,
): string | null {
  if (verifiedOnly && viewer) return translate(verifiedAndViewer);
  if (verifiedOnly) return translate(verifiedOnlyMsg);
  if (viewer) return translate(viewerOnlyMsg);
  return null;
}
