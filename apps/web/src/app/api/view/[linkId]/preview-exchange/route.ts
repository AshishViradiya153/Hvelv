import "server-only";

import { NextRequest } from "next/server";

import { LOG_IN_PATH } from "@/features/auth";
import { getServerSession, withAuth } from "@/features/auth/server";
import {
  clearPendingPreviewCookie,
  isPlausiblePreviewToken,
  loadAvailableAssetLink,
  readPendingPreviewCookie,
  resolveLinkPreviewAuth,
  setPendingPreviewCookie,
  setViewAssetCookie,
  syncPreviewCookie,
} from "@/features/viewer/server";
import { noStoreRedirect } from "@/lib/api/noStoreRedirect";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";

function cleanViewUrl(request: NextRequest, linkId: string): URL {
  const url = new URL(
    `/view/${encodeURIComponent(linkId)}`,
    request.nextUrl.origin,
  );
  // Non-secret intent flag; the signed cookie is the actual credential.
  url.searchParams.set("preview", "1");
  return url;
}

async function handlePreviewExchange(
  request: NextRequest,
  routeContext?: { params?: Promise<{ linkId: string }> | undefined },
) {
  const { linkId } = (await routeContext?.params) ?? {};
  if (!linkId) {
    return noStoreRedirect(new URL("/", request.nextUrl.origin));
  }

  await enforcePublicRateLimit({
    request,
    bucket: "view-preview-exchange",
    limit: 30,
    windowSeconds: 60,
    secondaryId: linkId,
    failClosed: true,
  });

  const queryToken = request.nextUrl.searchParams.get("token")?.trim() ?? null;
  const [pending, session] = await Promise.all([
    readPendingPreviewCookie(),
    getServerSession(),
  ]);
  const token = isPlausiblePreviewToken(queryToken)
    ? queryToken
    : pending?.linkId === linkId
      ? pending.token
      : null;

  if (!session) {
    const login = new URL(LOG_IN_PATH, request.nextUrl.origin);
    login.searchParams.set("returnTo", `/view/${encodeURIComponent(linkId)}`);
    const response = noStoreRedirect(login);
    // Keep the one-time token out of the login URL while the user signs in.
    if (token) setPendingPreviewCookie(response, linkId, token);
    return response;
  }

  const cleanUrl = cleanViewUrl(request, linkId);
  if (!token) return noStoreRedirect(cleanUrl);

  const availability = await loadAvailableAssetLink(linkId);
  if (!availability.ok) {
    const response = noStoreRedirect(cleanUrl);
    clearPendingPreviewCookie(response);
    return response;
  }

  const preview = await resolveLinkPreviewAuth({
    linkId,
    organizationId: availability.organizationId,
    previewToken: token,
    expectedUserId: session.user.id,
    mintViewAssetToken: true,
  });

  const response = noStoreRedirect(cleanUrl);
  clearPendingPreviewCookie(response);
  if (!preview.ok) return response;

  syncPreviewCookie(response, linkId, true, preview.userId);
  if (preview.viewAssetToken) {
    setViewAssetCookie(response, linkId, preview.viewAssetToken);
  }
  return response;
}

export const GET = withAuth(handlePreviewExchange, { scope: "public" });
