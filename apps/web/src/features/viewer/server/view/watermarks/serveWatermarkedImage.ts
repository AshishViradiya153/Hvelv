import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  VIEW_ASSET_CACHE_CONTROL,
  WATERMARK_CACHE_CONTROL,
} from "@/features/viewer/server/utils/tokens/viewAssetToken";
import { watermarkedAssetEtag } from "@/features/viewer/server/view/watermarks/assetEtag";
import { buildWatermarkViewer } from "@/features/viewer/server/view/watermarks/buildWatermarkViewer";
import { readCappedBytes } from "@/lib/api/bodyLimit";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { buildAttachmentDisposition } from "@/lib/storage/contentDisposition";
import { ifNoneMatchSatisfied } from "@/lib/storage/httpEtag";
import { discardResponseBody, fetchStorageUrl } from "@/lib/storage/safeFetch";
import { getSignedDownloadUrl } from "@/lib/storage/signedUrl";
import { streamS3 } from "@/lib/storage/streamS3";
import { isScriptableContent } from "@/lib/utils/file/scriptableContent";
import { validateWatermarkConfig } from "@/lib/utils/watermark/getWatermarkConfig";
import { watermarkImage } from "@/lib/utils/watermark/watermarkImage";

export type WatermarkLink = {
  id: string;
  enableWatermark: boolean | null;
  name: string | null;
  expiresAt?: Date | null | undefined;
  watermarkConfig: { watermarkConfig: unknown } | null;
  watermarkConfigJson: unknown;
};

const IMAGE_FETCH_TIMEOUT_MS = 30_000;

const SOURCE_FETCH_TTL_SEC = 5 * 60;

const WATERMARK_IMAGE_MAX_BYTES = 25 * 1024 * 1024;

async function fetchImageBuffer(imageUrl: string): Promise<Buffer> {
  const response = await fetchStorageUrl(imageUrl, {
    signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    discardResponseBody(response);
    throw new Error(
      `Failed to fetch image: ${response.status} ${response.statusText}`,
    );
  }

  return Buffer.from(
    await readCappedBytes(
      response,
      WATERMARK_IMAGE_MAX_BYTES,
      "Watermarked images must be 25 MB or smaller",
    ),
  );
}

const IMAGE_RESPONSE_CSP =
  "default-src 'none'; sandbox; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function imageResponse(
  buffer: Buffer,
  contentType: string,
  etag: string,
  contentDisposition?: string,
): NextResponse {
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": contentType,
      ...(contentDisposition
        ? { "Content-Disposition": contentDisposition }
        : {}),
      "Cache-Control": WATERMARK_CACHE_CONTROL,
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": IMAGE_RESPONSE_CSP,
      "Referrer-Policy": "no-referrer",
    },
  });
}

function notModifiedResponse(etag: string): NextResponse {
  return new NextResponse(null, {
    status: 304,
    headers: {
      ETag: etag,
      "Cache-Control": WATERMARK_CACHE_CONTROL,
    },
  });
}

export async function serveWatermarkedImage(options: {
  request: NextRequest;
  linkId: string;
  link: WatermarkLink;
  sourcePath: string;
  organizationId: string;
  defaultContentType?: string | undefined;
  storageTarget?: import("@hvelv/object-storage").StorageTarget | undefined;
  viewerEmail?: string | null | undefined;
  viewId?: string | null | undefined;
  /** Override for content whose URL is not version-keyed (e.g. agreement pages). */
  cacheControl?: string | undefined;
}): Promise<NextResponse> {
  const {
    request,
    linkId,
    link,
    sourcePath,
    organizationId,
    defaultContentType = "image/jpeg",
    storageTarget,
    viewerEmail,
  } = options;

  const watermarkConfig = link.enableWatermark
    ? validateWatermarkConfig({
        enableWatermark: link.enableWatermark,
        watermarkConfig: link.watermarkConfig,
        watermarkConfigJson: link.watermarkConfigJson,
      })
    : null;

  const watermarkOnView =
    watermarkConfig !== null && watermarkConfig.applyOn !== "download";

  if (!watermarkOnView) {
    // Never expose the presigned original; relay bytes through the app origin.
    return streamS3({
      organizationId,
      key: sourcePath,
      s3Options: storageTarget ? { target: storageTarget } : {},
      range: request.headers.get("range"),
      ifNoneMatch: request.headers.get("if-none-match"),
      ifRange: request.headers.get("if-range"),
      mime: defaultContentType,
      disposition: "inline",
      fileName: link.name || "image",
      cacheControl: options.cacheControl ?? VIEW_ASSET_CACHE_CONTROL,
    });
  }

  let viewerStamp: Awaited<ReturnType<typeof buildWatermarkViewer>>;
  try {
    viewerStamp = await buildWatermarkViewer(
      request,
      linkId,
      link.name,
      watermarkConfig.text,
      {
        organizationId,
        expiresAt: link.expiresAt,
        email: viewerEmail,
        sessionId: options.viewId ?? undefined,
      },
    );
  } catch (error) {
    console.error("Error building watermark viewer data:", error);
    return handleAndReturnError(
      new ApiError({
        status: 500,
        code: "internal_server_error",
        message: "Failed to watermark image",
      }),
    );
  }

  // Revalidate before S3 or the renderer; the caller authorized already.
  const etag = watermarkedAssetEtag({
    sourcePath,
    watermarkConfig,
    viewerStamp,
  });
  if (ifNoneMatchSatisfied(request.headers.get("if-none-match"), etag)) {
    return notModifiedResponse(etag);
  }

  const signedUrl = await getSignedDownloadUrl(
    sourcePath,
    organizationId,
    SOURCE_FETCH_TTL_SEC,
    storageTarget ? { target: storageTarget } : undefined,
  );
  if (!signedUrl) {
    return handleAndReturnError(
      new ApiError({
        status: 500,
        code: "internal_server_error",
        message: "Failed to generate image URL",
      }),
    );
  }

  let imageBuffer: Buffer;

  try {
    imageBuffer = await fetchImageBuffer(signedUrl);
  } catch (error) {
    if (error instanceof ApiError) {
      return handleAndReturnError(
        new ApiError({
          status: 413,
          code: "payload_too_large",
          message: error.message,
        }),
      );
    }
    console.error("Error fetching image:", error);
    return handleAndReturnError(
      new ApiError({
        status: 500,
        code: "internal_server_error",
        message: "Failed to fetch image",
      }),
    );
  }
  try {
    const watermarked = await watermarkImage({
      imageBuffer,
      watermarkConfig,
      viewerStamp,
    });

    // Sharp normally rasterizes SVG input, but never rely on that: a
    // scriptable source type is forced to download just like streamS3 does.
    // The declared MIME is the re-encoded output's, never the source's.
    const contentDisposition = isScriptableContent({
      mime: watermarked.contentType,
      fileName: link.name,
    })
      ? buildAttachmentDisposition(link.name || "image")
      : undefined;

    return imageResponse(
      watermarked.buffer,
      watermarked.contentType,
      etag,
      contentDisposition,
    );
  } catch (error) {
    console.error("Error applying watermark:", error);
    return handleAndReturnError(
      new ApiError({
        status: 500,
        code: "internal_server_error",
        message: "Failed to watermark image",
      }),
    );
  }
}
