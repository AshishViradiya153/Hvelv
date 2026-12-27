import "server-only";

import { NextRequest } from "next/server";

import type { Link } from "@hvelv/db";
import { PUBLIC_APP_URL } from "@hvelv/shared/lib/brand";

import { resolveLinkFacetFilters } from "@/features/content/shared/filters/linkFilterParams";
import {
  linkExpiresFilter,
  readPageParams,
  readTagIds,
  resolveDateFilter,
} from "@/features/content/shared/tables/params/tableParams";
import * as links from "@/features/links/server/links.service";
import { buildViewerLinkUrl } from "@/features/links/shared/viewerUrl";
import { ApiError } from "@/lib/api/errors";
import { assertValidTagIdParams } from "@/lib/api/placementParams";
import { readBooleanParam } from "@/lib/api/queryParams";
import { timezoneBoundResolver, tzFromParams } from "@/lib/localization/apiTz";
import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";
import { isUuid } from "@/lib/utils/isUuid";
import { getWatermarkConfig } from "@/lib/utils/watermark/getWatermarkConfig";

type LinkJsonSource = {
  id: string;
  name: string | null;
  linkType: Link["linkType"];
  isActive: boolean;
  isArchived: boolean;
  documentId: string | null;
  dataRoomId: string | null;
  key: string | null;
  allowDownload: boolean | null;
  emailProtected: boolean;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  organizationId: string;
  enableWatermark: boolean | null;
  watermarkConfigId: string | null;
  watermarkConfigJson: unknown;
  watermarkConfig?: { watermarkConfig: unknown } | null | undefined;
};

export function toLinkJson(link: LinkJsonSource) {
  const url = buildViewerLinkUrl(
    { id: link.id, key: link.key },
    PUBLIC_APP_URL,
  );
  const watermarkConfig = getWatermarkConfig(link);
  return {
    id: link.id,
    name: link.name ?? null,
    link_type: link.linkType,
    is_active: link.isActive,
    is_archived: link.isArchived,
    document_id: link.documentId ?? null,
    dataroom_id: link.dataRoomId ?? null,
    key: link.key ?? null,
    url,
    allow_download: link.allowDownload ?? false,
    email_protected: link.emailProtected,
    expires_at: link.expiresAt ? link.expiresAt.toISOString() : null,
    created_at: link.createdAt.toISOString(),
    updated_at: link.updatedAt.toISOString(),
    organization_id: link.organizationId,
    enable_watermark: link.enableWatermark ?? false,
    watermark_config_id: link.watermarkConfigId ?? null,
    watermark_text: watermarkConfig?.text ?? null,
    watermark_is_tiled: watermarkConfig?.isTiled ?? null,
    watermark_position: watermarkConfig?.position ?? null,
    watermark_rotation: watermarkConfig?.rotation ?? null,
    watermark_color: watermarkConfig?.color ?? null,
    watermark_font_size: watermarkConfig?.fontSize ?? null,
    watermark_opacity: watermarkConfig?.opacity ?? null,
    watermark_font_family: watermarkConfig?.fontFamily ?? null,
    watermark_apply_on: watermarkConfig?.applyOn ?? null,
    watermark_image: watermarkConfig?.image
      ? {
          url: watermarkConfig.image.url,
          width: watermarkConfig.image.width,
          height: watermarkConfig.image.height,
          scale: watermarkConfig.image.scale,
        }
      : null,
  };
}

export async function listLinksCore(
  request: NextRequest,
  context: {
    organizationId: string;
    organizationTimezone: string | null;
    actor: import("@/features/auth/server/api-key/actor").ApiActor;
  },
) {
  const searchParams = request.nextUrl.searchParams;
  const documentId = searchParams.get("documentId") || undefined;
  const dataRoomId = searchParams.get("dataRoomId") || undefined;
  const groupId = searchParams.get("groupId") || undefined;
  for (const [key, value] of [
    ["documentId", documentId],
    ["dataRoomId", dataRoomId],
    ["groupId", groupId],
  ] as const) {
    if (value && !isUuid(value)) {
      throw new ApiError({
        code: "bad_request",
        message: `Invalid ${key} filter: ${String(value)}`,
      });
    }
  }
  const sortParam = searchParams.get("sort");
  const sort = sortParam ? tryParseColumnSortParam(sortParam) : undefined;
  const name = searchParams.get("name") || undefined;
  const facetFilters = resolveLinkFacetFilters(searchParams);
  for (const value of facetFilters.domain ?? []) {
    if (value !== "default" && !isUuid(value)) {
      throw new ApiError({
        code: "bad_request",
        message: `Invalid domain filter: ${String(value)}`,
      });
    }
  }
  assertValidTagIdParams(searchParams);
  const tagIds = readTagIds(searchParams);
  const isArchived = readBooleanParam(searchParams, "isArchived");
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const boundResolver = timezoneBoundResolver(timeZone);
  const createdAt = resolveDateFilter(searchParams, "links", boundResolver);
  const expiresAtRange = linkExpiresFilter(searchParams, boundResolver);
  const { page, perPage } = readPageParams(searchParams);

  const result = await links.listLinks(context.actor, {
    documentId,
    dataRoomId,
    groupId,
    page,
    perPage,
    sort,
    name,
    linkType: facetFilters.linkType,
    linkStatus: facetFilters.linkStatus,
    linkExpiration: facetFilters.linkExpiration,
    allowDownloadFilter: facetFilters.allowDownload,
    dataroomAudience: facetFilters.dataroomAudience,
    advancedFilters: facetFilters.advanced,
    allowListQuery: facetFilters.allowListQuery,
    blockListQuery: facetFilters.blockListQuery,
    domain: facetFilters.domain,
    tagIds: tagIds.length > 0 ? tagIds : undefined,
    isArchived,
    createdAt,
    expiresAtRange,
  });

  return result;
}
