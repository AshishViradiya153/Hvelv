/** Expanded-row availability plus already-displayed numbers for optimistic panel paint. */
export interface DocumentAnalyticsTrackInput {
  views: number;
  visitors: number;
  lastViewed: Date | string | null | undefined;
}
