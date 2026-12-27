export function engagementRate(
  totalViews: number,
  bouncedViews: number,
): number {
  return totalViews > 0 ? ((totalViews - bouncedViews) / totalViews) * 100 : 0;
}
