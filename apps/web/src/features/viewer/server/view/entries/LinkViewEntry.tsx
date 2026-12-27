import "server-only";

import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { getSessionIfCookie } from "@/features/auth/server";
import { withInviteParams } from "@/features/sharing/server";
import { ViewerAppearanceBootScript } from "@/features/viewer/components/app/branding/ViewerAppearanceBootScript";
import { ViewerTimezoneCookie } from "@/features/viewer/components/app/branding/ViewerTimezoneCookie";
import { LinkViewClient } from "@/features/viewer/components/app/chrome/nav/LinkViewClient";
import { inferViewerKind } from "@/features/viewer/components/app/chrome/nav/viewerKind";
import { EmbedSignal } from "@/features/viewer/components/app/chrome/shell/boot/EmbedSignal";
import { ViewerEmbedDisabled } from "@/features/viewer/components/app/chrome/shell/boot/ViewerEmbedDisabled";
import { ViewerNotFound } from "@/features/viewer/components/app/chrome/shell/boot/ViewerNotFound";
import { ViewerRouteFallback } from "@/features/viewer/components/app/chrome/shell/boot/ViewerRouteFallback";
import { ViewerUnavailable } from "@/features/viewer/components/app/chrome/shell/boot/ViewerUnavailable";
import { previewTokenFrom } from "@/features/viewer/components/app/shared/viewTypes";
import { readViewerColorSchemeHint } from "@/features/viewer/server/branding/readViewerColorSchemeHint";
import { verifyLinkPreviewToken } from "@/features/viewer/server/view/auth/tokens/verifyLinkPreviewToken";
import {
  isPrefetchRequest,
  shouldMintOpenDocSsrView,
} from "@/features/viewer/server/view/flows/ssr/openDocSsrMint";
import {
  loadOpenDocSsrSource,
  loadSsrDocumentView,
} from "@/features/viewer/server/view/flows/ssr/ssrDocumentView";
import {
  isPreviewCookieFor,
  readPendingPreviewCookie,
} from "@/features/viewer/server/view/links/access/linkPreviewCookie";
import { redirectIfLinkExpired } from "@/features/viewer/server/view/links/access/viewLinkRedirect";
import { firstPaint } from "@/features/viewer/shared/view/analytics/pageOneUrl.ts";
import { hintFirstPaint } from "@/features/viewer/shared/view/flows/ssr/hintFirstPaint.ts";
import {
  canSsrIdentifiedOpenDoc,
  inviteParamsEmailFallback,
  isOpenDocumentLink,
  linkHasViewerGate,
  openDocSsrIdentity,
  redactPreAuthLink,
  shouldSkipAnonOpenDocSsr,
} from "@/features/viewer/shared/view/links/access/linkAccess.ts";
import type { LinkContext } from "@/lib/actions/linkData";
import { isBotUserAgent } from "@/lib/utils/userAgent";

type ViewerLink = NonNullable<LinkContext["link"]>;
type SearchParams = { [key: string]: string | string[] | undefined };

const VIEWABLE_LINK_TYPES = new Set([
  "DOCUMENT_LINK",
  "DOCUMENT_PERSONAL_LINK",
  "DATAROOM_LINK",
  "FILE_REQUEST_LINK",
]);

interface LinkViewEntryProps {
  data: LinkContext;
  searchParams: SearchParams;
  /** Dedicated embed viewer: in-frame states + host signals, never redirects. */
  embed?: boolean | undefined;
}

/** No route `loading.tsx` here - it would override the branching below. */
export async function LinkViewEntry({
  data,
  searchParams,
  embed = false,
}: LinkViewEntryProps) {
  const colorSchemeHint = await readViewerColorSchemeHint();
  if (data.unavailable) {
    return (
      <>
        {embed ? (
          <EmbedSignal status="error" reason={data.unavailable} />
        ) : null}
        <ViewerUnavailable reason={data.unavailable} />
      </>
    );
  }

  if (!data.link) {
    // In an iframe, an external expired/not-found redirect navigates the
    // frame to a third-party page (usually frame-denied → blank). Render
    // the state in-frame instead; top-level visits keep the redirect.
    if (!embed) {
      redirectIfLinkExpired(data.redirectUrl);
    }
    return (
      <>
        {embed ? <EmbedSignal status="error" reason="not_found" /> : null}
        <ViewerNotFound />
      </>
    );
  }

  const link = data.link;

  if (embed && !link.enableEmbed) {
    return (
      <>
        <EmbedSignal status="error" linkId={link.id} reason="embed_disabled" />
        <ViewerEmbedDisabled />
      </>
    );
  }

  if (!VIEWABLE_LINK_TYPES.has(link.linkType)) {
    return <ViewerNotFound />;
  }

  const isPreview =
    searchParams["preview"] === "1" &&
    isPreviewCookieFor(await cookies(), link.id);
  if (!isPreview && !embed) {
    const pendingPreview = await readPendingPreviewCookie();
    if (pendingPreview?.linkId === link.id) {
      redirect(`/api/view/${encodeURIComponent(link.id)}/preview-exchange`);
    }
  }

  const previewToken = previewTokenFrom(searchParams);
  const previewSession = previewToken
    ? await verifyLinkPreviewToken({
        linkId: link.id,
        organizationId: link.organizationId,
        previewToken,
      })
    : null;
  const hasValidSession = Boolean(
    data.dataroomSession?.hasValidSession ||
    data.collectSession?.hasValidSession ||
    previewSession?.ok ||
    isPreview,
  );

  const clientLink = hasValidSession ? link : redactPreAuthLink(link);

  if (
    (linkHasViewerGate(link) && !hasValidSession) ||
    canServerRenderContent(link, searchParams, isPreview)
  ) {
    return (
      <ResolvedLinkView
        data={data}
        link={clientLink}
        searchParams={searchParams}
        colorSchemeHint={colorSchemeHint}
        isPreview={isPreview}
        embed={embed}
      />
    );
  }

  return (
    <Suspense
      fallback={
        <LinkViewFallback
          link={clientLink}
          brandKit={data.brandKit ?? null}
          colorSchemeHint={colorSchemeHint}
        />
      }
    >
      <ResolvedLinkView
        data={data}
        link={clientLink}
        searchParams={searchParams}
        colorSchemeHint={colorSchemeHint}
        isPreview={isPreview}
        embed={embed}
      />
    </Suspense>
  );
}

function LinkViewFallback({
  link,
  brandKit,
  colorSchemeHint = null,
}: {
  link: ViewerLink;
  brandKit?:
    | import("@/features/viewer/shared/branding/viewerBrandKit.ts").ViewerBrandKit
    | null
    | undefined;
  colorSchemeHint?:
    | import("@/features/viewer/server/branding/viewerAppearanceBoot").ViewerColorSchemeHint
    | null
    | undefined;
}) {
  const variant =
    link.linkType === "DATAROOM_LINK"
      ? "dataroom"
      : link.linkType === "FILE_REQUEST_LINK"
        ? "collect"
        : "document";

  return (
    <>
      <ViewerAppearanceBootScript brandKit={brandKit ?? null} />
      <ViewerTimezoneCookie />
      <ViewerRouteFallback
        linkId={link.id}
        variant={variant}
        kind={
          variant === "document" ? inferViewerKind(link.document ?? null) : null
        }
        domain={link.domain}
        domainKey={link.key}
        brandKit={brandKit ?? null}
        colorSchemeHint={colorSchemeHint}
      />
    </>
  );
}

function openDocSsrGate(link: ViewerLink, searchParams: SearchParams) {
  return {
    isAgreement: link.document?.isAgreement,
    firstName: searchParams["firstName"],
    email: searchParams["email"],
  };
}

function canServerRenderContent(
  link: ViewerLink,
  searchParams: SearchParams,
  isPreview: boolean,
): boolean {
  if (
    isPreview ||
    !isOpenDocumentLink(link, link.linkType) ||
    link.dataRoomId ||
    previewTokenFrom(searchParams)
  ) {
    return false;
  }
  const gate = openDocSsrGate(link, searchParams);
  if (shouldSkipAnonOpenDocSsr(gate)) {
    return canSsrIdentifiedOpenDoc(gate);
  }
  return true;
}

async function ResolvedLinkView({
  data,
  link,
  searchParams,
  colorSchemeHint = null,
  isPreview,
  embed = false,
}: LinkViewEntryProps & {
  link: ViewerLink;
  colorSchemeHint?:
    | import("@/features/viewer/server/branding/viewerAppearanceBoot").ViewerColorSchemeHint
    | null
    | undefined;
  isPreview: boolean;
}) {
  const session = await getSessionIfCookie();
  const userEmail = session?.user.email || null;
  const userId = session?.user.id || null;

  const ssrEligible = canServerRenderContent(link, searchParams, isPreview);
  const headerList = await headers();
  const allowSsrMint = shouldMintOpenDocSsrView({
    isBot: isBotUserAgent(headerList.get("user-agent")),
    userAgent: headerList.get("user-agent"),
    isPrefetch: isPrefetchRequest(headerList),
  });
  const sourcePromise =
    ssrEligible && link.documentId && allowSsrMint
      ? loadOpenDocSsrSource(link.id, link.documentId)
      : null;

  const [{ searchParams: pageParams, effectiveEmail }, ssrView] =
    await Promise.all([
      withInviteParams(
        searchParams,
        link.id,
        inviteParamsEmailFallback(
          link,
          data.collectSession?.email ??
            data.dataroomSession?.email ??
            userEmail ??
            null,
        ),
      ),
      sourcePromise
        ? (async () => {
            const source = await sourcePromise;
            if (!source) return null;
            const isAgreement = Boolean(link.document?.isAgreement);
            return loadSsrDocumentView(
              link.id,
              link.documentId,
              isAgreement
                ? null
                : openDocSsrIdentity(openDocSsrGate(link, searchParams)),
              { source },
            );
          })()
        : Promise.resolve(null),
    ]);

  const earlyPaint = firstPaint({
    pages: ssrView?.viewData.pages,
    file: ssrView?.viewData.file,
    fileType: ssrView?.viewData.fileType,
  });
  if (earlyPaint) {
    hintFirstPaint(earlyPaint.url, earlyPaint.as);
  }

  return (
    <>
      {embed ? <EmbedSignal status="ready" linkId={link.id} /> : null}
      <ViewerAppearanceBootScript brandKit={data.brandKit ?? null} />
      <ViewerTimezoneCookie />
      <LinkViewClient
        link={link}
        organizationName={data.organization?.name ?? null}
        brandKit={data.brandKit ?? null}
        colorSchemeHint={colorSchemeHint}
        uploadPlanKey={data.uploadPlanKey ?? null}
        searchParams={pageParams}
        userEmail={effectiveEmail}
        userId={userId}
        dataroomSession={data.dataroomSession}
        collectSession={data.collectSession}
        initialViewData={ssrView?.viewData ?? null}
        analyticsProof={ssrView?.analyticsProof ?? null}
        isPreview={isPreview}
      />
    </>
  );
}
