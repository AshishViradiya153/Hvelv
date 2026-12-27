import { z } from "zod";

/** UA/geo/device/referrer fields shared by page-view and video-view ingestion. */
export const viewerEventEnvShape = {
  continent: z.string().optional().default(""),
  country: z.string().optional().default("Unknown"),
  city: z.string().optional().default("Unknown"),
  region: z.string().optional().default("Unknown"),
  latitude: z.string().optional().default("Unknown"),
  longitude: z.string().optional().default("Unknown"),
  vercelRegion: z.string().optional().default(""),
  ua: z.string().optional().default("Unknown"),
  browser: z.string().optional().default("Unknown"),
  browserVersion: z.string().optional().default("Unknown"),
  engine: z.string().optional().default("Unknown"),
  engineVersion: z.string().optional().default("Unknown"),
  os: z.string().optional().default("Unknown"),
  osVersion: z.string().optional().default("Unknown"),
  device: z.string().optional().default("Desktop"),
  deviceVendor: z.string().optional().default("Unknown"),
  deviceModel: z.string().optional().default("Unknown"),
  cpuArchitecture: z.string().optional().default("Unknown"),
  bot: z
    .union([z.boolean(), z.number().int().min(0).max(1)])
    .transform((value) =>
      typeof value === "boolean" ? (value ? 1 : 0) : value,
    ),
  referer: z.string().optional().default("(direct)"),
  refererUrl: z.string().optional().default("(direct)"),
} as const;
