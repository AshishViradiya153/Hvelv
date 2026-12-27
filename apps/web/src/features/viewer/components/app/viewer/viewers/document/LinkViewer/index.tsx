"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { ExternalLink, Globe, ShieldCheck } from "@hvelv/ui/components/icons";

import { useViewerBrandKit } from "@/features/viewer/components/app/branding";
import { ViewerHeader } from "@/features/viewer/components/app/chrome/shell/header/ViewerHeader";
import { useViewerNavbar } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";
import { trackLinkClickReliably } from "@/features/viewer/components/app/shared/reliableTracking";
import { HVELV_VIEWER_LOGO_TEXT } from "@/features/viewer/shared/branding/viewerBrandKit";
import { validateLinkUrl } from "@/lib/link/validateLinkUrl";

export interface LinkViewerProps {
  linkId: string;
  documentId: string;
  externalUri: string;
  documentName?: string | null | undefined;
  viewId?: string | undefined;
  versionNumber?: number | undefined;
  isPreview?: boolean | undefined;
  dataRoomId?: string | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  organizationName?: string | null | undefined;
}

export function LinkViewer({
  linkId,
  documentId,
  externalUri,
  documentName,
  viewId,
  versionNumber,
  isPreview = false,
  dataRoomId,
  domain,
  domainKey,
  organizationName = null,
}: LinkViewerProps) {
  const { t } = useLingui();

  const navbar = useViewerNavbar({
    linkId,
    domain,
    domainKey,
    dataRoomId,
    isPreview,
  });

  // Prefer the link owner's organization; fall back to the brand kit.
  const brandKit = useViewerBrandKit();
  const sharedByName =
    organizationName?.trim() || brandKit?.name.trim() || null;
  const productName = HVELV_VIEWER_LOGO_TEXT;

  // Click-only viewer: the click below is the sole analytics event.

  // Re-validate the stored row: only a clean http(s) URL is ever opened or shown.
  const linkTarget = useMemo(() => {
    const validation = validateLinkUrl(externalUri);
    return validation.success ? validation : null;
  }, [externalUri]);
  const safeHref = linkTarget?.url ?? null;
  const hostname = linkTarget?.hostname ?? null;

  const handleOpenLink = useCallback(() => {
    if (!safeHref) return;
    void trackLinkClickReliably({
      linkId,
      viewId: viewId ?? null,
      documentId,
      dataroomId: dataRoomId ?? null,
      pageNumber: "1",
      versionNumber: versionNumber ?? 1,
      href: externalUri,
      redirectUrl: safeHref,
      isPreview,
    });
    window.open(safeHref, "_blank", "noopener,noreferrer");
  }, [
    safeHref,
    linkId,
    viewId,
    documentId,
    dataRoomId,
    versionNumber,
    externalUri,
    isPreview,
  ]);

  // Keep the destination non-copyable so opens go through the tracked action.
  const preventUrlCopy = useCallback(
    (
      event:
        | React.ClipboardEvent<HTMLElement>
        | React.MouseEvent<HTMLElement>
        | React.DragEvent<HTMLElement>,
    ) => {
      event.preventDefault();
    },
    [],
  );

  const displayName = documentName?.trim() || hostname || t`Link`;

  return (
    <div className="bg-background flex h-full flex-col">
      <ViewerHeader navbar={navbar} />
      <div className="bg-muted/20 flex min-h-0 flex-1 flex-col items-center justify-center overflow-auto px-6 py-10 text-center">
        <div className="animate-in fade-in-0 zoom-in-95 flex w-full max-w-md flex-col items-center duration-200">
          <Globe
            className="text-muted-foreground/70 size-10 shrink-0"
            aria-hidden="true"
          />
          <h1
            className="text-foreground mt-4 line-clamp-2 text-2xl leading-tight font-semibold tracking-tight text-balance break-words"
            title={displayName}
          >
            {displayName}
          </h1>

          {sharedByName ? (
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
              {t`Shared by ${sharedByName}`}
            </p>
          ) : null}

          {safeHref ? (
            <p
              className="text-muted-foreground mt-3 w-full text-center font-mono text-xs leading-relaxed break-all select-none"
              onCopy={preventUrlCopy}
              onCut={preventUrlCopy}
              onContextMenu={preventUrlCopy}
              onDragStart={preventUrlCopy}
            >
              {safeHref}
            </p>
          ) : null}

          <Button
            type="button"
            onClick={handleOpenLink}
            disabled={!safeHref}
            size="lg"
            className="mt-6 min-w-56"
            icon={<ExternalLink className="size-4" />}
            text={t`Open link`}
          />

          <p className="text-muted-foreground mt-3 text-xs leading-relaxed">
            {safeHref ? (
              t`Opens in a new tab`
            ) : (
              <span className="text-destructive">
                {t`This link can't be opened.`}
              </span>
            )}
          </p>

          {safeHref ? (
            <p className="text-muted-foreground mt-8 flex max-w-sm items-start gap-2 text-left text-xs leading-relaxed">
              <ShieldCheck
                className="mt-0.5 size-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>
                {t`This opens an external website not operated by ${productName}. Check the web address before entering any personal information.`}
              </span>
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
