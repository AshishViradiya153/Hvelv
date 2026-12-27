import {
  createUploadBodySchema,
  uploadTargetSchema,
} from "@/features/documents/server/api-v1/upload";

import "server-only";

import { z } from "zod";

import { dataEnvelope, type RouteEntry } from "../schemas";

export const uploadRoutes: RouteEntry[] = [
  {
    method: "post",
    path: "/uploads",
    operationId: "createUpload",
    description:
      "Step 1 of an upload. Declare the file; the response carries presigned PUT URLs (one for files up to 100 MiB, else 100 MiB parts) and an `uploadId`. PUT each part's exact bytes with `headers`, then finalize with POST /documents or POST /documents/{id}/versions before `expiresAt`. Bytes never pass through this API, so any plan size works. Plan size and file-type limits apply here (403 `exceeded_limit`). Requires `Idempotency-Key` — a retry with the same key replays the same `uploadId` instead of creating an orphan upload.",
    bearer: true,
    requireIdempotencyKey: true,
    body: createUploadBodySchema,
    responses: {
      "201": {
        description: "Upload target",
        schema: dataEnvelope(uploadTargetSchema),
      },
    },
  },
  {
    method: "post",
    path: "/upload-image",
    operationId: "uploadImage",
    description:
      "Upload a prepared image (multipart `image` file plus `imageType`/`imageSubtype` text fields) and return its hosted URL. Requires `Idempotency-Key` and the `library:upload` permission.",
    bearer: true,
    bodyContent: {
      "multipart/form-data": {
        schema: z.object({
          image: z.file().describe("Image file."),
          imageType: z.enum(["metadata", "profile"]),
          imageSubtype: z.enum([
            "metaImage",
            "metaFavicon",
            "avatar",
            "logo",
            "banner",
          ]),
          identifier: z.string().optional(),
        }),
      },
    },
    requireIdempotencyKey: true,
    responses: {
      "200": {
        description: "Uploaded image URL",
        schema: dataEnvelope(z.object({ url: z.string() })),
      },
      "400": { description: "Missing/invalid fields or unsupported image" },
      "404": { description: "Not found" },
      "413": { description: "Image too large" },
    },
  },
];
