import { z } from "zod";

export interface EngagedViewer {
  /** Contact id; null for viewers with no contact and for anonymous visits. */
  viewerId: string | null;
  viewerName: string | null;
  viewerEmail: string | null;
  isInternal: boolean;
  isEmailVerified: boolean;
  /** Distinct document view sessions for this viewer. */
  views: number;
  /** Mean of each view's furthest-read percentage, 0-100. */
  avgViewedPercent: number;
  /** Total dwell/watch time in seconds, including replays. */
  timeSpentSeconds: number;
  lastViewed: Date;
  lastDownloaded: Date | null;
}

export interface EngagedViewersResult {
  viewers: EngagedViewer[];
  /** Full viewer count, even when the list is capped. */
  total: number;
  /** True when the row cap bound the result (totals are then partial). */
  truncated?: boolean | undefined;
}

/** Wire shape: dates are ISO strings; the hook revives them. */
export const engagedViewersWireSchema = z.object({
  viewers: z.array(
    z.object({
      viewerId: z.string().nullable(),
      viewerName: z.string().nullable(),
      viewerEmail: z.string().nullable(),
      isInternal: z.boolean(),
      isEmailVerified: z.boolean(),
      views: z.number(),
      avgViewedPercent: z.number(),
      timeSpentSeconds: z.number(),
      lastViewed: z.string(),
      lastDownloaded: z.string().nullable(),
    }),
  ),
  total: z.number(),
  truncated: z.boolean().optional(),
});
