import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { withAuth } from "@/features/auth/server";
import { servedVersionLabel } from "@/features/documents";
import {
  authorizeAssetRequest,
  buildWatermarkViewer,
} from "@/features/viewer/server";
import { readCappedBytes } from "@/lib/api/bodyLimit";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { routeParam } from "@/lib/api/routeParams";
import { requestId } from "@/lib/api/utils";
import { viewAssetCacheControl } from "@/lib/api/viewAssetAuth";
import { MAX_CAD_VIEW_BYTES } from "@/lib/constants/fileTypes";
import { buildContentDisposition } from "@/lib/storage/contentDisposition";
import { discardResponseBody, fetchStorageUrl } from "@/lib/storage/safeFetch";
import { getSignedDownloadUrl } from "@/lib/storage/signedUrl";
import { streamS3 } from "@/lib/storage/streamS3";
import { targetForVersionRow, versionS3Key } from "@/lib/storage/versionKey";
import { validateWatermarkConfig } from "@/lib/utils/watermark/getWatermarkConfig";
import {
  detectOoxmlKind,
  watermarkOoxmlBuffer,
} from "@/lib/utils/watermark/ooxmlWatermark";

const DEDICATED_ROUTE_TYPES = new Set(["pdf", "image"]);

/** Types the viewer streams inline to render; everything else reaching this
 * route is handed out as the original file, i.e. a download. */
const INLINE_VIEW_TYPES = new Set(["video", "audio", "cad"]);

const DOWNLOAD_TYPES = new Set(["zip"]);

async function getMedia(request: NextRequest, linkId: string) {
  await enforcePublicRateLimit({
    request,
    bucket: "view-media",
    limit: 120,
    windowSeconds: 60,
    secondaryId: linkId,
  });

  const authorized = await authorizeAssetRequest({
    request,
    linkId,
    document: "view",
    allowDownloadOnly: true,
  });
  if (!authorized.ok) return authorized.response;

  const { doc, link, organizationId } = authorized;
  const version = doc?.version;
  // canView authorizes viewing, not possession: originals of non-inline
  // types (zip, docs, sheets, …) are downloads and need canDownload.
  // Oversize CAD is download-only by profile, so its stream is one too.
  const isOversizeCad =
    version?.type === "cad" && version.fileSize > MAX_CAD_VIEW_BYTES;
  if (
    doc?.downloadOnly &&
    version &&
    INLINE_VIEW_TYPES.has(version.type ?? "") &&
    !isOversizeCad
  ) {
    throw new ApiError({
      code: "forbidden",
      message: "This document is download-only",
    });
  }
  if (
    version &&
    (!INLINE_VIEW_TYPES.has(version.type ?? "") || isOversizeCad) &&
    authorized.access?.canDownload !== true
  ) {
    throw new ApiError({ code: "forbidden", message: "Download not allowed" });
  }
  if (!version || DEDICATED_ROUTE_TYPES.has(version.type ?? "")) {
    throw new ApiError({
      code: "not_found",
      message: "Media file not found",
    });
  }

  const key =
    (version.type === "video" || version.type === "audio") &&
    version.transcodedFilePath
      ? version.transcodedFilePath
      : version.originalFilePath;

  if (!key) {
    throw new ApiError({
      code: "not_found",
      message: "Media file not found",
    });
  }

  const stampedTarget = targetForVersionRow(version);

  // Possession parity: download watermarking stamps OOXML or fails
  // closed — inline media counts too (its bytes are savable), so
  // unstamperable types fail closed like single downloads.
  const watermarkConfig = link.enableWatermark
    ? validateWatermarkConfig({
        enableWatermark: link.enableWatermark,
        watermarkConfig: link.watermarkConfig,
        watermarkConfigJson: link.watermarkConfigJson,
      })
    : null;
  const isPossession =
    !INLINE_VIEW_TYPES.has(version.type ?? "") ||
    isOversizeCad ||
    (watermarkConfig !== null && watermarkConfig.applyOn !== "view");
  if (watermarkConfig && watermarkConfig.applyOn !== "view" && isPossession) {
    const ooxmlKind = detectOoxmlKind({
      type: version.type ?? null,
      contentType: version.contentType ?? null,
    });
    if (!ooxmlKind) {
      throw new ApiError({
        code: "forbidden",
        message: "This file type can't be watermarked for download",
      });
    }
    const sourceKey = versionS3Key(version, organizationId);
    const signedUrl = await getSignedDownloadUrl(
      sourceKey,
      organizationId,
      5 * 60,
      stampedTarget ? { target: stampedTarget } : undefined,
    );
    const fetched = await fetchStorageUrl(signedUrl, {
      signal: AbortSignal.timeout(30_000),
    });
    if (!fetched.ok) {
      discardResponseBody(fetched);
      throw new ApiError({
        code: "internal_server_error",
        message: "Preview is not available.",
      });
    }
    const buffer = Buffer.from(
      await readCappedBytes(
        fetched,
        50 * 1024 * 1024,
        "Watermarked downloads must be 50 MB or smaller",
      ),
    );
    const stamped = await watermarkOoxmlBuffer(
      buffer,
      ooxmlKind,
      watermarkConfig,
      await buildWatermarkViewer(
        request,
        linkId,
        link.name,
        watermarkConfig.text,
        {
          organizationId,
          expiresAt: link.expiresAt ?? null,
          email: authorized.watermarkEmail,
        },
      ),
    );
    const fileName = version.originalFileName || doc.document.name || "media";
    return new NextResponse(new Uint8Array(stamped), {
      headers: {
        "Content-Type": version.contentType || "application/octet-stream",
        "Content-Disposition": buildContentDisposition(
          DOWNLOAD_TYPES.has(version.type ?? "") ? "attachment" : "inline",
          fileName,
        ),
        "Cache-Control": viewAssetCacheControl(authorized.auth.isPreview),
        "Content-Length": String(stamped.length),
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      },
    });
  }

  const label = servedVersionLabel({
    type: version.type,
    contentType: version.contentType,
    originalFileName: version.originalFileName,
    transcodedFilePath: version.transcodedFilePath,
    docName: doc.document.name,
    fallbackName: "media",
    fallbackMime: "application/octet-stream",
  });

  return streamS3({
    organizationId,
    key,
    s3Options: stampedTarget ? { target: stampedTarget } : {},
    range: request.headers.get("range"),
    ifNoneMatch: request.headers.get("if-none-match"),
    ifRange: request.headers.get("if-range"),
    mime: label.mime,
    disposition: DOWNLOAD_TYPES.has(version.type ?? "")
      ? "attachment"
      : "inline",
    fileName: label.fileName,
    cacheControl: viewAssetCacheControl(authorized.auth.isPreview),
  });
}

async function handleViewMediaRoute(
  request: NextRequest,
  routeContext?: { params?: Promise<{ linkId: string }> | undefined },
) {
  try {
    const params = (await routeContext?.params) ?? {};
    const linkId = routeParam(params, "linkId");
    if (!linkId) {
      throw new ApiError({ code: "not_found", message: "Link not found" });
    }
    return await getMedia(request, linkId);
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const GET = withAuth(handleViewMediaRoute, { scope: "public" });
