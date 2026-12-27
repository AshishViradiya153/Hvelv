import "server-only";

import { cookies } from "next/headers";

import {
  parseViewerColorSchemeHint,
  VIEWER_COLOR_SCHEME_COOKIE,
  type ViewerColorSchemeHint,
} from "./viewerAppearanceBoot";

/** Prior-visit hint written by the viewer boot script (SYSTEM kits only). */
export async function readViewerColorSchemeHint(): Promise<ViewerColorSchemeHint | null> {
  const jar = await cookies();
  return parseViewerColorSchemeHint(jar.get(VIEWER_COLOR_SCHEME_COOKIE)?.value);
}
