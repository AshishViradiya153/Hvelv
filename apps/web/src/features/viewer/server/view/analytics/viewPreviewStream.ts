import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { recordAuditLog } from "@/features/analytics/server";
import {
  resolvePreviewStream,
  streamVersionInline,
} from "@/features/documents/server";
import { WATERMARK_CACHE_CONTROL } from "@/features/viewer/server/utils/tokens/viewAssetToken";
import { markViewDownloaded } from "@/features/viewer/server/view/analytics/markViewDownloaded";
import { authorizeAssetRequest } from "@/features/viewer/server/view/auth/gate/authorizeAssetRequest";
import { watermarkedAssetEtag } from "@/features/viewer/server/view/watermarks/assetEtag";
import { buildWatermarkViewer } from "@/features/viewer/server/view/watermarks/buildWatermarkViewer";
import { serveWatermarkedImage } from "@/features/viewer/server/view/watermarks/serveWatermarkedImage";
import { readCappedBytes } from "@/lib/api/bodyLimit";
import { ApiError } from "@/lib/api/errors";
import { viewAssetCacheControl } from "@/lib/api/viewAssetAuth";
import { buildContentDisposition } from "@/lib/storage/contentDisposition";
import { ifNoneMatchSatisfied } from "@/lib/storage/httpEtag";
import { discardResponseBody, fetchStorageUrl } from "@/lib/storage/safeFetch";
import { getSignedDownloadUrl } from "@/lib/storage/signedUrl";
import { streamS3 } from "@/lib/storage/streamS3";
import { targetForVersionRow, versionS3Key } from "@/lib/storage/versionKey";
import { validateWatermarkConfig } from "@/lib/utils/watermark/getWatermarkConfig";
import { watermarkPdfBuffer } from "@/lib/utils/watermark/watermarkPdf";

const PREVIEW_FETCH_TIMEOUT_MS = 30_000;

const PREVIEW_FETCH_TTL_SEC = 5 * 60;

const WATERMARK_PDF_MAX_BYTES = 50 * 1024 * 1024;
const WATERMARK_PDF_MAX_PAGES = 500;

export async function streamViewPreview(request: NextRequest, linkId: string) {
  const authorized = await authorizeAssetRequest({
    request,
    linkId,
    document: "view",
    allowDownloadOnly: true,
  });
  if (!authorized.ok) {
    return authorized.response;
  }

  const { doc, link, organizationId, watermarkEmail: viewerEmail } = authorized;
  if (!doc) {
    throw new ApiError({
      code: "not_found",
      message: "Document not found",
    });
  }

  const { kind, meta } = resolvePreviewStream(doc.version);

  // Download-only docs reach this stream only as sheet/csv possession
  // (gated below); every preview kind is denied.
  if (doc.downloadOnly && kind !== "sheet" && kind !== "csv") {
    throw new ApiError({
      code: "forbidden",
      message: "This document is download-only",
    });
  }

  // Sheet/CSV previews hand over the original file: possession, not just
  // viewing (same rule as the /media route's non-inline originals).
  if (
    (kind === "sheet" || kind === "csv") &&
    authorized.access?.canDownload !== true
  ) {
    throw new ApiError({
      code: "forbidden",
      message: "Download not allowed",
    });
  }
  // Enabled-but-broken config fails closed instead of serving clean bytes.
  const watermarkConfig = link.enableWatermark
    ? validateWatermarkConfig({
        enableWatermark: link.enableWatermark,
        watermarkConfig: link.watermarkConfig,
        watermarkConfigJson: link.watermarkConfigJson,
      })
    : null;

  const watermarkOnView =
    watermarkConfig !== null && watermarkConfig.applyOn !== "download";

  // Possession parity with ZIP/media: sheet/csv originals cannot be
  // stamped, so a download-watermarked link fails closed here too.
  if (
    (kind === "sheet" || kind === "csv") &&
    watermarkConfig !== null &&
    watermarkConfig.applyOn !== "view"
  ) {
    throw new ApiError({
      code: "forbidden",
      message: "This file type can't be watermarked for download",
    });
  }

  // Fail-closed parity with /media: inline media that cannot be stamped must
  // not stream clean just because it came through the preview URL.
  const inlineType =
    doc.version.type === "video" ||
    doc.version.type === "audio" ||
    doc.version.type === "cad";
  if (
    inlineType &&
    watermarkConfig !== null &&
    watermarkConfig.applyOn !== "view"
  ) {
    throw new ApiError({
      code: "forbidden",
      message: "This file type can't be watermarked for download",
    });
  }

  // Images must not bypass view watermarking via the preview stream: the
  // dedicated /image route returns the watermarked rendition.
  if (kind === "image" && watermarkOnView) {
    return serveWatermarkedImage({
      request,
      linkId,
      link,
      sourcePath: versionS3Key(doc.version, organizationId),
      organizationId,
      defaultContentType: doc.version.contentType || meta.fallbackMime,
      viewerEmail,
      viewId: authorized.viewId,
      storageTarget: targetForVersionRow(doc.version),
    });
  }

  // Docs/slides preview as their converted PDF, never the original bytes.
  const pdfSourceKey =
    kind === "pdf" && doc.version.convertedPdfPath
      ? doc.version.convertedPdfPath
      : null;

  if (watermarkOnView && meta.fallbackMime === "application/pdf") {
    try {
      const viewerStamp = await buildWatermarkViewer(
        request,
        linkId,
        link.name,
        watermarkConfig.text,
        {
          organizationId,
          expiresAt: link.expiresAt ?? null,
          email: viewerEmail,
          sessionId: authorized.viewId ?? undefined,
        },
      );

      const etag = watermarkedAssetEtag({
        sourcePath: pdfSourceKey ?? versionS3Key(doc.version, organizationId),
        watermarkConfig,
        viewerStamp,
      });
      if (ifNoneMatchSatisfied(request.headers.get("if-none-match"), etag)) {
        return new NextResponse(null, {
          status: 304,
          headers: {
            ETag: etag,
            "Cache-Control": WATERMARK_CACHE_CONTROL,
          },
        });
      }

      const stampedTarget = targetForVersionRow(doc.version);
      const signedUrl = await getSignedDownloadUrl(
        pdfSourceKey ?? versionS3Key(doc.version, organizationId),
        organizationId,
        PREVIEW_FETCH_TTL_SEC,
        stampedTarget ? { target: stampedTarget } : undefined,
      );

      const response = await fetchStorageUrl(signedUrl, {
        signal: AbortSignal.timeout(PREVIEW_FETCH_TIMEOUT_MS),
      });
      if (!response.ok) {
        discardResponseBody(response);
        throw new Error(
          `Failed to fetch preview: ${response.status} ${response.statusText}`,
        );
      }

      const pdfBuffer = Buffer.from(
        await readCappedBytes(
          response,
          WATERMARK_PDF_MAX_BYTES,
          "Watermarked PDF previews must be 50 MB or smaller",
        ),
      );

      const watermarked = await watermarkPdfBuffer({
        pdfBuffer,
        watermarkConfig,
        viewerStamp,
        maxPages: WATERMARK_PDF_MAX_PAGES,
      });

      return new NextResponse(new Uint8Array(watermarked), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": buildContentDisposition(
            "inline",
            meta.fallbackName,
          ),
          "Cache-Control": WATERMARK_CACHE_CONTROL,
          ETag: etag,
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
        },
      });
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      console.error("Error watermarking PDF preview:", error);
      throw new ApiError({
        code: "internal_server_error",
        message: "Preview is not available.",
      });
    }
  }

  if (pdfSourceKey) {
    const stampedTarget = targetForVersionRow(doc.version);
    return streamS3({
      organizationId,
      key: pdfSourceKey,
      s3Options: stampedTarget ? { target: stampedTarget } : {},
      range: request.headers.get("range"),
      ifNoneMatch: request.headers.get("if-none-match"),
      ifRange: request.headers.get("if-range"),
      mime: "application/pdf",
      disposition: "inline",
      fileName: meta.fallbackName,
      cacheControl: viewAssetCacheControl(authorized.auth.isPreview),
    });
  }

  const response = await streamVersionInline({
    request,
    organizationId,
    version: doc.version,
    docName: doc.document.name,
    fallbackMime: meta.fallbackMime,
    fallbackName: meta.fallbackName,
    cacheControl: viewAssetCacheControl(authorized.auth.isPreview),
  });

  // Sheet/CSV previews hand over the original file (possession): audit it as
  // a download when bytes were served (not 304/416), regardless of Range.
  if (
    (kind === "sheet" || kind === "csv") &&
    (response.status === 200 || response.status === 206)
  ) {
    await markViewDownloaded(authorized.viewId ?? "");
    // The View row is loaded with the session: its stored email is the
    // actor's real identity, so the audit never degrades to "Anonymous".
    const actorEmail =
      viewerEmail ||
      authorized.view?.viewerEmail ||
      authorized.viewerEmail ||
      undefined;
    void recordAuditLog({
      organizationId,
      dataroomId: link.dataRoomId ?? "",
      linkId: link.id,
      // One possession event per view+document: range fetches and a later
      // explicit download must not multiply the audit rows.
      eventId: `possession_${authorized.viewId ?? "anon"}_${doc.document.id}`,
      action: link.dataRoomId
        ? "DATAROOM_DOCUMENT_DOWNLOADED"
        : "DOCUMENT_DOWNLOADED",
      actor: {
        id: authorized.view?.viewerId ?? "anonymous",
        name: actorEmail ?? "Anonymous",
        email: actorEmail,
        type: "VIEWER",
      },
      targets: [
        {
          type: "document",
          id: doc.document.id,
          metadata: { name: doc.document.name },
        },
      ],
      metadata: {
        viewId: authorized.viewId,
        previewKind: kind,
        possession: true,
      },
      req: request,
    });
  }
  return response;
}
