"use client";

import type { ZodType } from "zod";

import { viewAssetAuthHeaders } from "@/features/viewer/shared/view/auth/gate/viewAssetClientAuth.ts";
import { documentIdFromUrl } from "@/features/viewer/shared/view/links/loads/documentIdFromUrl.ts";
import { toRequestError } from "@/lib/api/clientErrors";
import { fetchWithRemint } from "@/lib/tracking/syncViewAssetCookie";

export function assetTokenEpoch(token?: string | null | undefined): string {
  if (!token) return "";
  let hash = 5381;
  for (let i = 0; i < token.length; i += 1) {
    hash = ((hash << 5) + hash + token.charCodeAt(i)) | 0;
  }
  return String(hash >>> 0);
}

/** Same-origin view-asset GET with Bearer + remint-once on 401. */
export async function viewAssetFetcher<JSON = unknown>(
  linkId: string,
  input: string,
  assetToken?: string | null,
  signal?: AbortSignal | null,
): Promise<JSON> {
  const res = await fetchWithRemint(
    linkId,
    input,
    {
      credentials: "same-origin",
      headers: viewAssetAuthHeaders(assetToken),
      signal,
    },
    { assetToken, documentId: documentIdFromUrl(input) },
  );

  if (!res.ok) {
    throw await toRequestError(res);
  }

  const body: unknown = await res.json();
  return body as JSON;
}

/** Schema-validated variant of `viewAssetFetcher` (same auth + remint flow). */
export async function viewAssetFetcherSchema<T>(
  linkId: string,
  input: string,
  schema: ZodType<T>,
  assetToken?: string | null,
  signal?: AbortSignal | null,
): Promise<T> {
  const body: unknown = await viewAssetFetcher<unknown>(
    linkId,
    input,
    assetToken,
    signal,
  );
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new Error("Invalid API response");
  }
  return parsed.data;
}
