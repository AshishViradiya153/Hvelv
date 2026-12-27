import { cookies } from "next/headers";

import { db } from "@hvelv/db";

import { getSessionIfCookie } from "@/features/auth/server";
import { getDocProfile, type DocProfile } from "@/features/content/server";
import {
  loadDocEnforcementFlags,
  withInviteParams,
} from "@/features/sharing/server";

import "server-only";

import { ViewerAppearanceBootScript } from "@/features/viewer/components/app/branding/ViewerAppearanceBootScript";
import { ViewerTimezoneCookie } from "@/features/viewer/components/app/branding/ViewerTimezoneCookie";
import { ViewerNotFound } from "@/features/viewer/components/app/chrome/shell/boot/ViewerNotFound";
import { ViewerUnavailable } from "@/features/viewer/components/app/chrome/shell/boot/ViewerUnavailable";
import { previewTokenFrom } from "@/features/viewer/components/app/shared/viewTypes";
import { DocViewClient } from "@/features/viewer/components/doc/DocViewClient";
import { readViewerColorSchemeHint } from "@/features/viewer/server/branding/readViewerColorSchemeHint";
import { verifyLinkPreviewToken } from "@/features/viewer/server/view/auth/tokens/verifyLinkPreviewToken";
import { isPreviewCookieFor } from "@/features/viewer/server/view/links/access/linkPreviewCookie";
import { redirectIfLinkExpired } from "@/features/viewer/server/view/links/access/viewLinkRedirect";
import {
  inviteParamsEmailFallback,
  isClosedGroupLink,
  linkHasViewerGate,
  redactPreAuthLink,
} from "@/features/viewer/shared/view/links/access/linkAccess.ts";
import type { LinkContext } from "@/lib/actions/linkData";

type SearchParams = { [key: string]: string | string[] | undefined };

interface DocViewEntryProps {
  data: LinkContext;
  documentId: string;
  searchParams: SearchParams;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
}

export async function DocViewEntry({
  data,
  documentId,
  searchParams,
  domain,
  domainKey,
}: DocViewEntryProps) {
  if (data.unavailable) {
    return <ViewerUnavailable reason={data.unavailable} />;
  }

  if (!data.link) {
    redirectIfLinkExpired(data.redirectUrl);
    return <ViewerNotFound />;
  }

  const link = data.link;

  if (link.linkType !== "DATAROOM_LINK" || !link.dataRoomId) {
    return <ViewerNotFound />;
  }

  const previewToken = previewTokenFrom(searchParams);
  const previewSession = previewToken
    ? await verifyLinkPreviewToken({
        linkId: link.id,
        organizationId: link.organizationId,
        previewToken,
      })
    : null;
  const isPreview =
    searchParams["preview"] === "1" &&
    isPreviewCookieFor(await cookies(), link.id);
  const hasValidSession = Boolean(
    data.dataroomSession?.hasValidSession || previewSession?.ok || isPreview,
  );

  const session = await getSessionIfCookie();
  const userEmail = session?.user.email || null;
  const userId = session?.user.id || null;

  // Closed GROUP links are gated too: no other gate may be configured, and
  // the doc profile (name/type/size/externalUri) must not ship pre-auth.
  const gated = linkHasViewerGate(link) || isClosedGroupLink(link);
  const enforcement = await loadDocEnforcementFlags(db, {
    dataRoomId: link.dataRoomId,
    documentId,
    linkId: link.id,
    audienceType: link.audienceType ?? "GENERAL",
    groupId: link.audienceType === "GROUP" ? link.groupId : null,
    linkAllowDownload: link.allowDownload,
    isPreview,
    organizationId: link.organizationId,
    viewerId: data.dataroomSession?.viewerId ?? null,
  });
  const canView = enforcement.placed && enforcement.effective.canView;
  const profile =
    (gated && !hasValidSession) || !canView
      ? null
      : await getDocProfile(documentId, link.dataRoomId);
  const clientLink =
    gated && !hasValidSession
      ? redactPreAuthLink(link)
      : !canView
        ? { ...link, document: null }
        : link;

  return (
    <ResolvedDocView
      data={data}
      link={clientLink}
      dataRoomId={link.dataRoomId}
      documentId={documentId}
      searchParams={searchParams}
      initialProfile={profile}
      domain={domain}
      domainKey={domainKey}
      userEmail={userEmail}
      userId={userId}
      isPreview={isPreview}
    />
  );
}

async function ResolvedDocView({
  data,
  link,
  dataRoomId,
  documentId,
  searchParams,
  initialProfile,
  domain,
  domainKey,
  userEmail,
  userId,
  isPreview,
}: DocViewEntryProps & {
  link: NonNullable<LinkContext["link"]>;
  dataRoomId: string;
  initialProfile: DocProfile | null;
  userEmail: string | null;
  userId: string | null;
  isPreview: boolean;
}) {
  const [colorSchemeHint, inviteResolved] = await Promise.all([
    readViewerColorSchemeHint(),
    withInviteParams(
      searchParams,
      link.id,
      inviteParamsEmailFallback(
        link,
        data.dataroomSession?.email ?? userEmail ?? null,
      ),
    ),
  ]);

  const { searchParams: pageParams, effectiveEmail } = inviteResolved;

  return (
    <>
      <ViewerAppearanceBootScript brandKit={data.brandKit ?? null} />
      <ViewerTimezoneCookie />
      <DocViewClient
        key={`${link.id}-${documentId}`}
        link={link}
        brandKit={data.brandKit ?? null}
        colorSchemeHint={colorSchemeHint}
        openedDocumentProfile={initialProfile}
        documentId={documentId}
        dataRoomId={dataRoomId}
        searchParams={pageParams}
        userEmail={effectiveEmail}
        userId={userId}
        dataroomSession={data.dataroomSession}
        domain={domain}
        domainKey={domainKey}
        isPreview={isPreview}
        organizationName={data.organization?.name ?? null}
      />
    </>
  );
}
