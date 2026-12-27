import { z } from "zod";

import { VIDEO_EVENT_TYPES } from "@/lib/tracking/videoEventTypes";

/** One reported slice of time on a page; anything longer is not a real reading. */
const MAX_EVENT_DURATION_MS = 6 * 60 * 60 * 1000;

const version32 = z.number().int().min(1).max(2_147_483_647);

/** Stable per-event identity: safe for a URL/query and for retries. */
const eventIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/);

/** Ids/proofs are bounded: legit values are ~36/~hundreds of chars; caps
 * bound log/parse abuse by a proof holder. */
const boundedId = z.string().min(1).max(128);
const boundedProof = z.string().max(4096);
const boundedUrl = z.string().max(2048);

export const pageViewSchema = z.object({
  eventId: eventIdSchema.optional(),
  linkId: boundedId,
  documentId: boundedId.nullable().optional(),
  viewId: boundedId,
  dataroomId: boundedId.nullable().optional(),
  versionNumber: version32.optional(),
  time: z.number().int(), // Client-side timestamp in milliseconds
  duration: z.number().int().min(0).max(MAX_EVENT_DURATION_MS),
  // Digits only, bounded: pipes cast pageNumber to Int32 for ordering, so
  // an arbitrary string from a proven viewer would poison every chart
  // query for that document permanently.
  pageNumber: z.union([
    z.number().int().min(0).max(1_000_000).transform(String),
    z
      .string()
      .regex(/^\d{1,7}$/)
      .refine((v) => Number(v) <= 1_000_000),
  ]),
  isPreview: z.boolean().optional().default(false),
  proof: boundedProof.optional(),
});

export const linkClickSchema = z.object({
  eventId: eventIdSchema.optional(),
  linkId: boundedId,
  viewId: boundedId.nullable().optional(),
  documentId: boundedId.nullable().optional(),
  dataroomId: boundedId.nullable().optional(),
  pageNumber: z
    .union([
      z.number().int().min(0).max(1_000_000).transform(String),
      z
        .string()
        .regex(/^\d{1,7}$/)
        .refine((v) => Number(v) <= 1_000_000),
    ])
    .optional(),
  versionNumber: version32.optional(),
  href: boundedUrl,
  redirectUrl: boundedUrl,
  timestamp: z.string().max(64).optional(),
  isPreview: z.boolean().optional().default(false),
  proof: boundedProof.optional(),
});

export const roomDocClickSchema = z.object({
  eventId: eventIdSchema.optional(),
  linkId: boundedId,
  viewId: boundedId.nullable().optional(),
  documentId: boundedId,
  dataroomId: boundedId.optional(),
  isPreview: z.boolean().optional().default(false),
  proof: boundedProof.optional(),
});

export const videoViewSchema = z
  .object({
    eventId: eventIdSchema.optional(),
    linkId: boundedId,
    documentId: boundedId.nullable().optional(),
    viewId: boundedId,
    dataroomId: boundedId.nullable().optional(),
    versionNumber: z.number().int().min(1).max(2_147_483_647).optional(),
    time: z.number().int(), // Client-side timestamp in milliseconds
    eventType: z.enum(VIDEO_EVENT_TYPES),
    startTime: z.number().int().min(0).max(2_147_483_647), // Seconds
    endTime: z.number().int().min(0).max(2_147_483_647), // Seconds
    playbackRate: z
      .number()
      .min(0)
      .max(327.67)
      .transform((rate) => Math.round(rate * 100)), // 1.5 -> 150
    volume: z
      .number()
      .min(0)
      .max(1)
      .transform((vol) => Math.round(vol * 100)), // 0.7 -> 70
    isMuted: z
      .union([z.boolean(), z.number().int().min(0).max(1)])
      .transform((value) =>
        typeof value === "boolean" ? (value ? 1 : 0) : value,
      ),
    isFocused: z
      .union([z.boolean(), z.number().int().min(0).max(1)])
      .transform((value) =>
        typeof value === "boolean" ? (value ? 1 : 0) : value,
      ),
    isFullscreen: z
      .union([z.boolean(), z.number().int().min(0).max(1)])
      .transform((value) =>
        typeof value === "boolean" ? (value ? 1 : 0) : value,
      ),
    isPreview: z.boolean().optional().default(false),
    proof: boundedProof.optional(),
  })
  .refine((data) => data.startTime <= data.endTime, {
    error: "startTime must be <= endTime",
    path: ["startTime"],
  })
  .refine((data) => data.endTime - data.startTime <= 14_400, {
    error: "video view span must be 4 hours or less",
    path: ["endTime"],
  });
