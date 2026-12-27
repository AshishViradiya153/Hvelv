import {
  previewTokenFrom,
  type ViewPayload,
} from "@/features/viewer/components/app/shared/viewTypes";
import type { ViewerColorSchemeHint } from "@/features/viewer/server/branding/viewerAppearanceBoot";
import type { ViewerBrandKit } from "@/features/viewer/shared/branding/viewerBrandKit.ts";
import type { LinkContext } from "@/lib/actions/linkData";

export interface LinkViewSharedProps {
  // The server entry only mounts these views for a resolved link; the
  // nullable LinkContext shape is narrowed here so views don't re-assert it.
  link: NonNullable<LinkContext["link"]>;
  organizationName?: string | null | undefined;
  brandKit?: ViewerBrandKit | null | undefined;
  colorSchemeHint?: ViewerColorSchemeHint | null | undefined;
  uploadPlanKey?: LinkContext["uploadPlanKey"] | undefined;
  searchParams: { [key: string]: string | string[] | undefined };
  userEmail?: string | null | undefined;
  userId?: string | null | undefined;
  dataroomSession?: LinkContext["dataroomSession"] | undefined;
  collectSession?: LinkContext["collectSession"] | undefined;
  initialViewData?: ViewPayload | null | undefined;
  analyticsProof?: string | null | undefined;
  isPreview?: boolean | undefined;
}

// Sessions collapse to a boolean: hasValidSession never carries identity to the client.
export function computeInitialViewLoading(
  link: NonNullable<LinkContext["link"]>,
  hasRestrictions: boolean,
  viewerSession:
    | LinkContext["dataroomSession"]
    | LinkContext["collectSession"]
    | null
    | undefined,
  searchParams: { [key: string]: string | string[] | undefined },
  isPreview = false,
): boolean {
  const previewToken = previewTokenFrom(searchParams);
  const preview = isPreview || Boolean(previewToken);

  if (link.linkType === "DATAROOM_LINK" && link.dataRoomId) {
    const hasValidSession = Boolean(viewerSession?.hasValidSession || preview);
    if (hasRestrictions) return hasValidSession;
    return true;
  }

  if (link.linkType === "FILE_REQUEST_LINK") {
    const hasValidSession = Boolean(
      preview ||
      (viewerSession?.hasValidSession &&
        viewerSession.email?.trim() &&
        viewerSession.viewId?.trim()),
    );
    if (hasRestrictions) return hasValidSession;
    return true;
  }

  return false;
}
