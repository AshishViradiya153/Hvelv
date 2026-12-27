"use client";

import { assetTokenFromUrl } from "@/features/viewer/shared/view/links/loads/assetTokenFromUrl.ts";
import { documentIdFromUrl } from "@/features/viewer/shared/view/links/loads/documentIdFromUrl.ts";
import { refreshAssetUrl } from "@/features/viewer/shared/view/links/loads/refreshAssetUrl.ts";
import {
  reloadForStaleView,
  remintAssetToken,
  type RemintedAssetToken,
} from "@/lib/tracking/syncViewAssetCookie";

export type PreloadStatus = "ok" | "error" | "aborted";

type RemintSlot = {
  promise: Promise<RemintedAssetToken | null> | null;
};

const remintByLink = new Map<string, RemintSlot>();

export function sharedRemintAssetToken(
  linkId: string,
  opts?: {
    assetToken?: string | null | undefined;
    documentId?: string | null | undefined;
  },
): Promise<string | null> {
  return sharedRemint(linkId, opts).then((result) => {
    if (!result) return null;
    if (result.versionChanged)
      reloadForStaleView(
        result.versionId,
        `${linkId}:${opts?.documentId ?? ""}`,
      );
    return result.token;
  });
}

function sharedRemint(
  linkId: string,
  opts?: {
    assetToken?: string | null | undefined;
    documentId?: string | null | undefined;
  },
): Promise<RemintedAssetToken | null> {
  const key = `${linkId}:${opts?.documentId ?? ""}`;
  let slot = remintByLink.get(key);
  if (!slot) {
    slot = { promise: null };
    remintByLink.set(key, slot);
  }
  if (!slot.promise) {
    slot.promise = remintAssetToken(linkId, {
      assetToken: opts?.assetToken,
      documentId: opts?.documentId,
    }).finally(() => {
      const current = remintByLink.get(key);
      if (current === slot) remintByLink.delete(key);
    });
  }
  return slot.promise;
}

function loadOnce(
  url: string,
  signal?: AbortSignal,
): Promise<"ok" | "error" | "aborted"> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve("aborted");
      return;
    }
    const img = new Image();
    const settle = (result: "ok" | "error" | "aborted") => {
      img.onload = null;
      img.onerror = null;
      signal?.removeEventListener("abort", onAbort);
      resolve(result);
    };
    const onAbort = () => settle("aborted");
    signal?.addEventListener("abort", onAbort, { once: true });
    img.onload = () => settle("ok");
    img.onerror = () => settle("error");
    img.decoding = "async";
    img.src = url;
  });
}

export async function preloadImageWithRemint(
  url: string,
  opts?: {
    linkId?: string | null | undefined;
    signal?: AbortSignal | undefined;
  },
): Promise<PreloadStatus> {
  const trimmed = url.trim();
  if (!trimmed) return "error";

  const first = await loadOnce(trimmed, opts?.signal);
  if (first !== "error") return first;

  const linkId = opts?.linkId?.trim();
  if (!linkId || opts?.signal?.aborted) return "error";

  const result = await sharedRemint(linkId, {
    assetToken: assetTokenFromUrl(trimmed),
    documentId: documentIdFromUrl(trimmed),
  });
  if (!result || opts?.signal?.aborted) return "error";
  if (result.versionChanged) {
    // Bail: loading new-version bytes into the stale payload would mix
    // versions; the reload re-renders from the new primary.
    reloadForStaleView(
      result.versionId,
      `${linkId}:${documentIdFromUrl(trimmed) ?? ""}`,
    );
    return "error";
  }

  const nextUrl = refreshAssetUrl(trimmed, result.token);
  return loadOnce(nextUrl, opts?.signal);
}
