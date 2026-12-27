import "server-only";

import type { NextRequest } from "next/server";

import { db } from "@hvelv/db";

import { buildWatermarkViewer } from "@/features/viewer/server/view/watermarks/buildWatermarkViewer";
import { ApiError } from "@/lib/api/errors";
import { validateWatermarkConfig } from "@/lib/utils/watermark/getWatermarkConfig";

type LinkForWatermark = {
  enableWatermark: boolean | null;
  watermarkConfig?:
    | {
        watermarkConfig: unknown;
      }
    | null
    | undefined;
  watermarkConfigJson: unknown;
} & {
  id: string;
  name: string | null;
  organizationId: string | null;
  expiresAt?: Date | null | undefined;
};

export type LinkZipWatermarkView = {
  id?: string | null | undefined;
  viewedAt: Date | null | undefined;
  viewerEmail: string | null | undefined;
  verified?: boolean | null | undefined;
  viewerId?: string | null | undefined;
  link: LinkForWatermark | null;
};

export async function linkZipWatermark(
  request: NextRequest,
  view: LinkZipWatermarkView,
) {
  const { link } = view;
  if (!link) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Link data missing for export",
    });
  }
  // Link.name is nullable; the single-document path already falls back.
  const linkName = link.name || "Untitled Link";

  if (!link.enableWatermark) {
    return { enabled: false as const };
  }
  // Enabled but config missing/invalid must fail closed (mirrors single
  // download): returning {enabled:false} would ship a clean ZIP.
  const watermarkConfig = validateWatermarkConfig(link);
  if (watermarkConfig.applyOn === "view") {
    return { enabled: false as const };
  }

  // Stamp proven identity only (verified Viewer row); the delivery address
  // (notifyEmail) is caller-chosen and must never become forensic identity.
  const provenEmail =
    view.verified && view.viewerId && link.organizationId
      ? ((
          await db.query.Viewer.findFirst({
            columns: { email: true },
            where: { id: view.viewerId, organizationId: link.organizationId },
          })
        )?.email ?? null)
      : null;
  const viewerStamp = await buildWatermarkViewer(
    request,
    link.id,
    linkName,
    watermarkConfig.text,
    {
      organizationId: link.organizationId,
      expiresAt: link.expiresAt,
      email: provenEmail,
      sessionId: view.id ?? view.viewerId ?? undefined,
    },
  );

  return {
    enabled: true as const,
    config: watermarkConfig,
    viewerStamp,
  };
}
