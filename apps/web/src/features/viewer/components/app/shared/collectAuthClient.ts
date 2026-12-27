"use client";

import {
  isAuthOnlyViewSuccess,
  toAuthOnlyView,
  type ViewResponse,
} from "@/features/viewer/shared/utils/tracking/viewApi.ts";

import type { ViewPayload } from "./viewTypes";

export function parseAuthResult(
  data: ViewResponse,
  options: {
    linkId: string;
    email: string;
  },
): ViewPayload | null {
  if (!isAuthOnlyViewSuccess(data)) {
    return null;
  }

  const auth = toAuthOnlyView(data, options.email);
  const viewId = auth.viewId?.trim() || "";
  if (!viewId || viewId === options.linkId) {
    return null;
  }
  if (!auth.viewerEmail?.trim()) {
    return null;
  }

  return {
    viewId,
    viewerId: auth.viewerId ?? null,
    viewerEmail: auth.viewerEmail,
  };
}
