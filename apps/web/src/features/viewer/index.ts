export * from "./hooks/load/prefetchWindow";
export { createWatermarkOptimistic } from "./shared/view/watermarks/index.ts";
export { pickDefaultBrandKitId } from "./shared/branding/viewerBrandKit";
export { PoweredByBadge } from "./components/app/view-auth/PoweredByBadge";
export { ViewerNotFound } from "./components/app/chrome/shell/boot/ViewerNotFound";
export { ViewerFileLoadError } from "./components/app/chrome/shell/boot/ViewerFileLoadError";
export { NotFoundGridBackground } from "./components/app/chrome/shell/boot/NotFoundGridBackground";
export {
  sendTrackingBeacon,
  trackPageViewReliably,
  drainPageViewQueue,
  flushPageViewQueue,
} from "./components/app/shared/reliableTracking";
export { readDownloadError } from "./components/downloads/downloadClient";
export { useDelayedSkeleton } from "./hooks/zoom/useDelayedSkeleton";
export { DownloadOptionsDialog } from "./components/downloads/DownloadOptionsDialog";
export { useOptionalDownloads } from "./components/downloads/DownloadProvider";
export type { DownloadOptions } from "./components/downloads/types";

export { DownloadDock } from "./components/downloads/DownloadDock";
export { DownloadProvider } from "./components/downloads/DownloadProvider";
export { DownloadsCenter } from "./components/downloads/DownloadsCenter";
export { DownloadsNavItem } from "./components/downloads/DownloadsNavItem";
export { useDualExpandedRows } from "./hooks/zoom/useDualExpandedRows";
export {
  BANNER_PRESETS,
  resolveBannerDisplayUrl,
} from "./shared/branding/bannerPresets";
export { useSystemPrefersDark } from "./shared/branding/useSystemPrefersDark";
export {
  normalizeAppearanceMode,
  normalizeRoomContentLayout,
  normalizeViewerBrand,
  resolveAppearanceTheme,
  resolveViewerBrandIcon,
  type ViewerAppearanceMode,
} from "./shared/branding/viewerBrandKit";
export {
  getViewerDisplayLabel,
  getViewerDisplayName,
  getViewerInitials,
} from "./shared/utils/display/viewerDisplay";
export { isSafeLinkHref } from "./shared/utils/links/linkHrefSafety";
export {
  assetTokenEpoch,
  viewAssetFetcherSchema,
} from "./shared/view/auth/gate/viewAssetFetcher";
export {
  deleteWatermarkOptimistic,
  deleteWatermarksOptimistic,
  isPendingWatermarkId,
  updateWatermarkOptimistic,
  watermarksCatalogStore,
} from "./shared/view/watermarks";

export { type WatermarkPreset } from "./shared/view/watermarks/watermarksCatalog";

export { type ViewerBrandKit } from "./shared/branding/viewerBrandKit";
export { viewerDownloadIsOwner } from "./shared/downloads/viewerDownloadOwnership";
export {
  downloadZipWatermarkPolicy,
  zipWatermarkPolicyMismatch,
} from "./shared/downloads/watermarkPolicy";
export {
  isReportOrgAuthorized,
  isReportViewAuthorized,
} from "./shared/report/reportAuthorization";
export {
  URGENT_REASONS,
  VIEWER_REPORT_REASON_LABELS,
  viewerReportBodySchema,
} from "./shared/report/reportSchema";
export { isCollectSessionReady, sessionAccess } from "./shared/session/match";
export {
  type LinkDocumentProfile,
  linkEmailAccess,
  linkHasPassword,
  linkRequiresEmail,
} from "./shared/view/links/access/linkAccess";
