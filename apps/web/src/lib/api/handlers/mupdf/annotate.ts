import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  WATERMARK_APPLY_ON_VALUES,
  WATERMARK_FONT_FAMILIES,
  type WatermarkConfig,
} from "@/features/links/shared/utils/linkUtils";
import { readCappedBytes } from "@/lib/api/bodyLimit";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { assertInternalAuth } from "@/lib/api/internalAuth";
import { enforceRateLimit } from "@/lib/api/rateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import { MAX_PAGES_LIMIT } from "@/lib/constants/content";
import { MAX_PDF_PROCESS_BYTES } from "@/lib/mupdf/runtime";
import { buildAttachmentDisposition } from "@/lib/storage/contentDisposition";
import { isHostedImageUrl } from "@/lib/storage/hostedImageUrl";
import {
  assertStorageUrlAllowed,
  discardResponseBody,
  fetchStorageUrl,
  storageHttpAllowed,
} from "@/lib/storage/safeFetch";
import { watermarkImage } from "@/lib/utils/watermark/watermarkImage";
import { watermarkPdfBuffer } from "@/lib/utils/watermark/watermarkPdf";
import { fileNameWithPdfExt } from "@/lib/utils/watermark/watermarkUtils";

/** Global budget, not per IP: every request comes from this app's own server and would share one bucket. */
const ANNOTATE_RATE_LIMIT = 300;
const ANNOTATE_RATE_WINDOW_SEC = 60;

function loggableHost(raw: string): string {
  try {
    return new URL(raw).host;
  } catch {
    return "invalid-url";
  }
}

const FONT_FAMILIES = new Set(WATERMARK_FONT_FAMILIES);

function assertValidWatermarkConfig(
  config: unknown,
): asserts config is WatermarkConfig {
  if (!config || typeof config !== "object") {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid or missing watermark config",
    });
  }
  const c = config as Record<string, unknown>;

  const hasText =
    typeof c["text"] === "string" && c["text"]["trim"]()["length"] > 0;
  if (typeof c["text"] !== "string" || c["text"]["length"] > 2000) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid watermark text",
    });
  }
  if (c["image"] !== undefined) {
    if (typeof c["image"] !== "object" || c["image"] === null) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid watermark image",
      });
    }
    const img = c["image"] as Record<string, unknown>;
    if (
      typeof img["url"] !== "string" ||
      img["url"]["startsWith"]("data:") ||
      !isHostedImageUrl(img["url"])
    ) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid watermark image",
      });
    }
    if (
      typeof img["width"] !== "number" ||
      img["width"] <= 0 ||
      typeof img["height"] !== "number" ||
      img["height"] <= 0
    ) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid watermark image dimensions",
      });
    }
    const scale = Number(img["scale"]);
    if (!Number.isFinite(scale) || scale < 0.02 || scale > 1) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid watermark image scale",
      });
    }
  }
  if (!hasText && c["image"] === undefined) {
    throw new ApiError({
      code: "bad_request",
      message: "Watermark text or an image is required",
    });
  }
  if (typeof c["isTiled"] !== "boolean") {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid isTiled value",
    });
  }
  if (
    typeof c["rotation"] !== "number" ||
    c["rotation"] < 0 ||
    c["rotation"] > 360
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid rotation value",
    });
  }
  if (typeof c["color"] !== "string" || !/^#[0-9A-Fa-f]{6}$/.test(c["color"])) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid color value",
    });
  }
  if (
    typeof c["fontSize"] !== "number" ||
    c["fontSize"] < 8 ||
    c["fontSize"] > 72
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid font size",
    });
  }
  if (
    typeof c["opacity"] !== "number" ||
    c["opacity"] < 0 ||
    c["opacity"] > 1
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid opacity value",
    });
  }

  if (
    c["fontFamily"] !== undefined &&
    !FONT_FAMILIES.has(
      c["fontFamily"] as (typeof WATERMARK_FONT_FAMILIES)[number],
    )
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid font family",
    });
  }
  if (
    c["applyOn"] !== undefined &&
    !WATERMARK_APPLY_ON_VALUES.includes(
      c["applyOn"] as (typeof WATERMARK_APPLY_ON_VALUES)[number],
    )
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid applyOn value",
    });
  }
}

const viewerStampSchema = z.object({
  email: z.string().max(320).optional(),
  date: z.string().min(1).max(200),
  ipAddress: z.string().max(64).optional(),
  link: z.string().max(2048).optional(),
  time: z.string().min(1).max(200),
  company: z.string().max(200).optional(),
  device: z.string().max(100).optional(),
  expiry: z.string().max(100).optional(),
  sessionId: z.string().max(200).optional(),
  geo: z.string().max(100).optional(),
});

const annotateBodySchema = z.object({
  url: z.string().min(1).max(2048),
  watermarkConfig: z.unknown(),
  viewerStamp: viewerStampSchema,
  numPages: z.number().int().positive().max(MAX_PAGES_LIMIT).optional(),
  originalFileName: z.string().max(500).optional(),
  fileType: z.enum(["pdf", "image"]),
});
export async function handlePost(request: NextRequest) {
  const startTime = Date.now();

  try {
    assertInternalAuth(request);

    const { url, watermarkConfig, viewerStamp, originalFileName, fileType } =
      annotateBodySchema.parse(await readJsonBody(request));

    assertValidWatermarkConfig(watermarkConfig);

    let fetchUrl: URL;
    try {
      fetchUrl = assertStorageUrlAllowed(url, {
        allowHttp: storageHttpAllowed(),
      });
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error(
        `URL validation failed: ${errorMsg} (host: ${loggableHost(url)})`,
      );
      throw new ApiError({
        code: "bad_request",
        message: `Invalid URL: ${errorMsg}`,
      });
    }

    await enforceRateLimit({
      namespace: "internal",
      identifier: "internal-annotate",
      bucket: "internal-annotate",
      limit: ANNOTATE_RATE_LIMIT,
      windowSeconds: ANNOTATE_RATE_WINDOW_SEC,
    });

    let response: Response;
    try {
      response = await fetchStorageUrl(fetchUrl, {
        timeoutMs: 60_000,
        headers: {
          Accept: fileType === "image" ? "image/*" : "application/pdf",
        },
      });

      if (!response.ok) {
        discardResponseBody(response);
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error(
        `Failed to fetch ${fileType === "image" ? "image" : "PDF"} in conversion process with error: ${errorMsg} (host: ${fetchUrl.host})`,
      );

      throw new ApiError({
        code: "internal_server_error",
        message: `Failed to fetch ${fileType === "image" ? "image" : "PDF"}: ${errorMsg}`,
      });
    }

    const sourceBytes = await readCappedBytes(
      response,
      MAX_PDF_PROCESS_BYTES,
      "Source document too large.",
    );

    if (fileType === "image") {
      const imageBuffer = Buffer.from(sourceBytes);

      const watermarkedImage = await watermarkImage({
        imageBuffer,
        watermarkConfig,
        viewerStamp: {
          email: viewerStamp.email,
          date: viewerStamp.date,
          time: viewerStamp.time,
          link: viewerStamp.link,
          ipAddress: viewerStamp.ipAddress,
          company: viewerStamp.company,
          device: viewerStamp.device,
          expiry: viewerStamp.expiry,
          sessionId: viewerStamp.sessionId,
          geo: viewerStamp.geo,
        },
      });

      // The service re-encodes, so the declared type is the output's.
      const contentType = watermarkedImage.contentType;
      const ext =
        contentType === "image/jpeg"
          ? ".jpg"
          : contentType === "image/webp"
            ? ".webp"
            : contentType === "image/gif"
              ? ".gif"
              : contentType === "image/tiff"
                ? ".tiff"
                : ".png";
      const nameWithoutExt = originalFileName
        ? originalFileName.replace(/\.[^/.]+$/, "")
        : "image";
      const finalFilename = `${nameWithoutExt}${ext}`;

      return new NextResponse(Buffer.from(watermarkedImage.buffer), {
        headers: {
          "Content-Type": contentType,
          "Content-Disposition": buildAttachmentDisposition(finalFilename),
          "Content-Length": watermarkedImage.buffer.length.toString(),
          "Cache-Control": "private, no-store",
        },
      });
    }

    const pdfBuffer = Buffer.from(sourceBytes);

    const pdf = await watermarkPdfBuffer({
      pdfBuffer,
      watermarkConfig,
      viewerStamp,
      maxPages: MAX_PAGES_LIMIT,
    });

    const filename = fileNameWithPdfExt(originalFileName);

    return new NextResponse(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": buildAttachmentDisposition(filename),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error(`[annotate] failed after ${Date.now() - startTime}ms`, error);
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
