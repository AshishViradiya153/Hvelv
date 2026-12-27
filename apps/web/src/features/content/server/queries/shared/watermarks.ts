/* @license Enterprise */

import type { WatermarkPreset } from "@/features/viewer";

import "server-only";

import { count, db, desc, eq, max } from "@hvelv/db";
import { Link, watermarkConfig } from "@hvelv/db/schema";

import { singleflight } from "@/lib/utils/async/singleflight";

interface WatermarksOptions {
  organizationId: string;
}

export interface WatermarksVersion {
  count: number;
  maxUpdatedAtMs: number;
  /** Part of the catalog version: link reassignment leaves
   *  `watermarkConfig.updatedAt` untouched. */
  linkCount: number;
}

export async function getWatermarksVersion(
  organizationId: string,
): Promise<WatermarksVersion> {
  return singleflight(`watermarks-version:${organizationId}`, () =>
    loadWatermarksVersion(organizationId),
  );
}

async function loadWatermarksVersion(
  organizationId: string,
): Promise<WatermarksVersion> {
  const [configAgg, linkAgg] = await Promise.all([
    db
      .select({
        count: count(),
        maxUpdated: max(watermarkConfig.updatedAt),
      })
      .from(watermarkConfig)
      .where(eq(watermarkConfig.organizationId, organizationId)),
    db
      .select({ linkCount: count() })
      .from(Link)
      .innerJoin(
        watermarkConfig,
        eq(Link.watermarkConfigId, watermarkConfig.id),
      )
      .where(eq(watermarkConfig.organizationId, organizationId)),
  ]);
  const config = configAgg[0];
  const link = linkAgg[0];

  return {
    count: config?.count ?? 0,
    maxUpdatedAtMs: config?.maxUpdated?.getTime() ?? 0,
    linkCount: link?.linkCount ?? 0,
  };
}

export function buildWatermarksEtag(version: WatermarksVersion): string {
  return `"${version.count}-${version.maxUpdatedAtMs}-l${version.linkCount}"`;
}

export async function getWatermarks(
  params: WatermarksOptions,
): Promise<WatermarkPreset[]> {
  const watermarkConfigs = await db
    .select({
      id: watermarkConfig.id,
      name: watermarkConfig.name,
      watermarkConfig: watermarkConfig.watermarkConfig,
      linkCount: db.$count(
        Link,
        eq(Link.watermarkConfigId, watermarkConfig.id),
      ),
      createdAt: watermarkConfig.createdAt,
      updatedAt: watermarkConfig.updatedAt,
    })
    .from(watermarkConfig)
    .where(eq(watermarkConfig.organizationId, params.organizationId))
    .orderBy(desc(watermarkConfig.createdAt), desc(watermarkConfig.id));

  return watermarkConfigs.map((config) => {
    const watermark =
      (config.watermarkConfig as {
        text?: string | undefined;
        image?:
          | {
              url: string;
              width: number;
              height: number;
              scale: number;
            }
          | undefined;
        isTiled?: boolean | undefined;
        position?: string | undefined;
        rotation?: number | undefined;
        color?: string | undefined;
        fontSize?: number | undefined;
        opacity?: number | undefined;
        fontFamily?: string | undefined;
        applyOn?: "both" | "view" | "download" | undefined;
      } | null) ?? {};

    // Normalize legacy JSONB: only contract-valid values pass through.
    const image =
      watermark.image &&
      typeof watermark.image.width === "number" &&
      typeof watermark.image.height === "number" &&
      typeof watermark.image.scale === "number"
        ? watermark.image
        : undefined;
    return {
      id: config.id,
      name: config.name,
      text: watermark.text || "",
      image,
      isTiled: watermark.isTiled ?? false,
      position: watermark.position || "center",
      rotation: watermark.rotation ?? 45,
      color: watermark.color || "#000000",
      fontSize: watermark.fontSize ?? 12,
      opacity: watermark.opacity ?? 0.5,
      fontFamily:
        typeof watermark.fontFamily === "string"
          ? watermark.fontFamily
          : undefined,
      applyOn:
        watermark.applyOn === "both" ||
        watermark.applyOn === "view" ||
        watermark.applyOn === "download"
          ? watermark.applyOn
          : undefined,
      linkCount: config.linkCount,
      createdAt: config.createdAt,
      updatedAt: config.updatedAt,
    };
  });
}
