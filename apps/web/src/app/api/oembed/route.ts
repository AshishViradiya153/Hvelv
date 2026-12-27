import "server-only";

import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { normalizeDomain } from "@hvelv/shared/lib/domain";

import { withAuth } from "@/features/auth/server";
import { getLinkData, getLinkDataByDomainAndKey } from "@/lib/actions/linkData";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";
import { getAppUrl } from "@/lib/env/envAccessors";
import { isServeableStoredImageUrl } from "@/lib/storage/imageUrl";
import { buildIframeCode } from "@/lib/utils/embedSnippet";
import {
  SOCIAL_CARD_HEIGHT,
  SOCIAL_CARD_WIDTH,
} from "@/lib/utils/file/prepareImage";
import { clampOembedSize, resolveOembedTarget } from "@/lib/utils/oembed";

function appOrigin(): string {
  try {
    return new URL(getAppUrl()).origin;
  } catch {
    return "https://app.hvelv.io";
  }
}

/** oEmbed endpoint: rich embed only for embedding-enabled links; `url` is parsed, never fetched. */
async function handleGetOembed(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "oembed",
      limit: 60,
      windowSeconds: 60,
    });

    const urlParam = request.nextUrl.searchParams.get("url");
    if (!urlParam) {
      throw new ApiError({
        code: "bad_request",
        message: "Missing url parameter",
      });
    }
    const format = request.nextUrl.searchParams.get("format");
    if (format && format !== "json") {
      throw new ApiError({
        code: "bad_request",
        message: "Only format=json is supported",
      });
    }

    const target = resolveOembedTarget(urlParam, appOrigin());
    if (!target) {
      throw new ApiError({
        code: "not_found",
        message: "No embeddable link at this URL",
      });
    }

    const cookieStore = await cookies();
    const data =
      target.kind === "app"
        ? await getLinkData(target.identifier, {
            headers: request.headers,
            cookieStore,
          })
        : await getLinkDataByDomainAndKey(
            normalizeDomain(target.domain),
            target.key,
            { headers: request.headers, cookieStore },
          );

    if (!data.link?.enableEmbed) {
      throw new ApiError({
        code: "not_found",
        message: "No embeddable link at this URL",
      });
    }

    const link = data.link;
    const embedUrl =
      target.kind === "app"
        ? `${target.origin}/view/${encodeURIComponent(target.identifier)}/embed`
        : `${target.origin}/embed/${encodeURIComponent(target.key)}`;

    const width = clampOembedSize(
      request.nextUrl.searchParams.get("maxwidth"),
      800,
      200,
      1920,
    );
    const height = clampOembedSize(
      request.nextUrl.searchParams.get("maxheight"),
      600,
      200,
      1080,
    );

    const title =
      link.name?.trim() ||
      (link.enableCustomMetaTag && link.metaTitle?.trim()
        ? link.metaTitle.trim()
        : null);

    const thumbnailUrl =
      link.enableCustomMetaTag &&
      link.metaImage &&
      isServeableStoredImageUrl(link.metaImage)
        ? link.metaImage.trim()
        : undefined;

    return NextResponse.json(
      {
        version: "1.0",
        type: "rich",
        ...(title ? { title } : {}),
        ...(data.organization?.name
          ? { author_name: data.organization.name }
          : {}),
        provider_name:
          target.kind === "domain"
            ? (data.organization?.name ?? "Hvelv")
            : "Hvelv",
        provider_url: target.origin,
        html: buildIframeCode(embedUrl, title, { width, height }),
        width,
        height,
        ...(thumbnailUrl
          ? {
              thumbnail_url: thumbnailUrl,
              thumbnail_width: SOCIAL_CARD_WIDTH,
              thumbnail_height: SOCIAL_CARD_HEIGHT,
            }
          : {}),
      },
      {
        headers: {
          "Cache-Control": "no-store",
          "Access-Control-Allow-Origin": "*",
        },
      },
    );
  } catch (error) {
    return handleAndReturnError(
      error,
      new Headers({ "Cache-Control": "no-store" }),
      {
        requestId: requestId(request.headers),
        method: request.method,
        url: request.nextUrl.pathname,
      },
    );
  }
}

export const GET = withAuth(handleGetOembed, { scope: "public" });
