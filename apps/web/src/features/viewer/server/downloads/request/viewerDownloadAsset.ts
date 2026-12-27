import "server-only";

import { ApiError } from "@/lib/api/errors";
import {
  authViewAssetTokens,
  type ViewAssetAuth,
} from "@/lib/api/viewAssetAuth";

/** One asset-auth answer for every viewer download door: the token must be
 *  valid, bound to this view, and a preview session may never download. */
export async function assertViewerDownloadAsset(args: {
  linkId: string;
  organizationId: string;
  viewId: string;
  assetToken?: string | null | undefined;
  fallbackAssetToken?: string | null | undefined;
  expectedVersionId?: string | null | undefined;
}): Promise<ViewAssetAuth & { viewId: string; isPreview: false }> {
  const auth = await authViewAssetTokens({
    linkId: args.linkId,
    organizationId: args.organizationId,
    assetToken: args.assetToken,
    fallbackAssetToken: args.fallbackAssetToken,
    expectedViewId: args.viewId,
    expectedVersionId: args.expectedVersionId,
  });
  if (!auth.ok || auth.viewId !== args.viewId) {
    throw new ApiError({ code: "unauthorized", message: "Unauthorized" });
  }
  if (auth.isPreview) {
    throw new ApiError({
      code: "forbidden",
      message: "Downloads are not available in preview",
    });
  }
  return { ...auth, viewId: args.viewId, isPreview: false };
}
