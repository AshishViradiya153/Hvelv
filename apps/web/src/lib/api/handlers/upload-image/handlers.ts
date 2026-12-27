import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { readCappedBytes } from "@/lib/api/bodyLimit";
import { ApiError } from "@/lib/api/errors";
import type { RouteParams } from "@/lib/api/routeParams";
import { buildImageKey, putR2Image } from "@/lib/storage/r2Images";
import { MAX_IMAGE_BYTES } from "@/lib/utils/file/imageLimits";
import { prepareImage } from "@/lib/utils/file/prepareImage";

const VALID_IMAGE_TYPES = new Set(["metadata", "profile"]);
const VALID_IMAGE_SUBTYPES = new Set([
  "metaImage",
  "metaFavicon",
  "avatar",
  "logo",
  "banner",
]);

/** Route body gate: the image plus multipart framing and the small text
 * fields. The authoritative check runs on the parsed file. */
export const IMAGE_MAX_BYTES = MAX_IMAGE_BYTES + 1024 * 1024;

/** Keep attacker-controlled names out of blob keys (no path traversal, no odd chars). */
function sanitizeSegment(name: string | null): string | null {
  if (!name || name.trim() === "") return null;
  const clean = name.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 64);
  return clean || null;
}

interface UploadImageArgs {
  organizationId: string;
}

async function uploadImageCore(req: NextRequest, context: UploadImageArgs) {
  // `req.formData()` buffers the entire multipart body before any size check.
  // Bound the read first; otherwise a chunked body with no/lying Content-Length
  // defeats the gateway's header-only gate and can exhaust memory.
  const bytes = await readCappedBytes(req, IMAGE_MAX_BYTES);
  const headers = new Headers(req.headers);
  headers.delete("content-length"); // stale: the buffered body has a new length
  const buffered = new Request(req.url, {
    method: "POST",
    headers,
    body: bytes,
  });
  const formData = await buffered.formData();
  const field = (name: string): string | null => {
    const value = formData.get(name);
    return typeof value === "string" ? value : null;
  };
  const rawFile = formData.get("image");
  const file = rawFile instanceof File ? rawFile : null;
  const imageType = field("imageType");
  const imageSubtype = field("imageSubtype");
  const identifier = sanitizeSegment(field("identifier"));

  if (!file || !imageType || !imageSubtype) {
    throw new ApiError({
      code: "bad_request",
      message: "Missing required fields",
    });
  }

  if (
    !VALID_IMAGE_TYPES.has(imageType) ||
    !VALID_IMAGE_SUBTYPES.has(imageSubtype)
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid image type",
    });
  }

  if (file.size > MAX_IMAGE_BYTES) {
    throw new ApiError({
      code: "payload_too_large",
      message: "Image is too large (max 10MB)",
    });
  }

  const image = await prepareImage(new Uint8Array(await file.arrayBuffer()), {
    socialCard: imageSubtype === "metaImage",
  });
  if (!image) {
    throw new ApiError({
      code: "bad_request",
      message: "Unsupported or invalid image",
    });
  }

  const organizationId = context.organizationId;
  const stem = sanitizeSegment(file.name)?.replace(/\.[^.]*$/, "") || "image";
  const filename = `${stem}.${image.extension}`;

  try {
    const key = buildImageKey({
      organizationId,
      imageType,
      imageSubtype,
      identifier: identifier ?? undefined,
      filename,
    });

    const url = await putR2Image({
      key,
      body: image.bytes,
      contentType: image.contentType,
    });

    return { url };
  } catch (error) {
    console.error("Failed to upload image:", error);
    throw new ApiError({
      code: "internal_server_error",
      message: "Failed to upload image",
    });
  }
}

export async function uploadImageV1(
  request: NextRequest,
  context: ApiKeyContext,
  _params: RouteParams,
) {
  assertOrgScoped(actorFromApiKey(context));
  const payload = await uploadImageCore(request, {
    organizationId: context.organizationId,
  });
  return context.transport === "session"
    ? NextResponse.json(payload)
    : NextResponse.json({ data: payload });
}
