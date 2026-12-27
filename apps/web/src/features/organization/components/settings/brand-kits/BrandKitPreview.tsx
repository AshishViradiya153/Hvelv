"use client";

import { useMemo, useState } from "react";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";

import { PUBLIC_APP_URL } from "@hvelv/shared/lib/brand";
import { BannerDotsFallback } from "@hvelv/ui/components/bannerDotsFallback";
import { cn } from "@hvelv/ui/lib/utils";

import { ViewerBrandLockup } from "@/features/organization/components/OrgBrandLockup";
import type { Icon } from "@/features/organization/shared/utils/orgIcon.ts";
import {
  normalizeAppearanceMode,
  normalizeRoomContentLayout,
  normalizeViewerBrand,
  resolveAppearanceTheme,
  resolveBannerDisplayUrl,
  resolveViewerBrandIcon,
  useSystemPrefersDark,
} from "@/features/viewer";

import type { BrandKitValues } from "./brandKitFormSchema";

type PreviewTab = "auth" | "dataroom" | "document";

interface BrandKitPreviewProps {
  values: BrandKitValues;
  className?: string | undefined;
  expanded?: boolean | undefined;
}

const SAMPLE_FILES = [
  { name: msg`Pitch deck.pdf`, meta: msg`PDF · 12 MB` },
  { name: msg`Data room index.xlsx`, meta: msg`XLSX · 240 KB` },
  { name: msg`NDA.pdf`, meta: msg`PDF · 180 KB` },
  { name: msg`Cap table.csv`, meta: msg`CSV · 48 KB` },
];

export function BrandKitPreview({
  values,
  className,
  expanded = false,
}: BrandKitPreviewProps) {
  const { t } = useLingui();
  const [tab, setTab] = useState<PreviewTab>("auth");

  const appearanceMode = normalizeAppearanceMode(values.appearanceMode);
  const systemIsDark = useSystemPrefersDark();
  const resolved = resolveAppearanceTheme(appearanceMode, systemIsDark);
  const isDark = resolved === "dark";

  const previewBrand = useMemo(
    () =>
      normalizeViewerBrand({
        logo: values.logo,
        name: values.name,
        logoClickUrl: null,
      }),
    [values.logo, values.name],
  );
  const logoIcon = useMemo(
    () => resolveViewerBrandIcon(previewBrand),
    [previewBrand],
  );
  const authTitle =
    values.authTitle.trim() || t`Required your action to continue`;
  const layout = normalizeRoomContentLayout(values.dataroomContentLayout);
  const layoutLabel = layout === "GALLERY" ? t`Gallery` : t`Table`;

  const tabs = useMemo(
    () =>
      [
        { id: "auth" as const, label: t`Auth` },
        { id: "dataroom" as const, label: t`Dataroom` },
        { id: "document" as const, label: t`Document` },
      ] as const,
    [t],
  );

  const viewHost = PUBLIC_APP_URL.replace(/^https?:\/\//, "");
  const address =
    tab === "auth"
      ? `${viewHost}/view/…`
      : tab === "dataroom"
        ? `${viewHost}/view/…/room`
        : `${viewHost}/view/…/doc`;

  const appearanceLabel =
    appearanceMode === "LIGHT"
      ? t`Light`
      : appearanceMode === "DARK"
        ? t`Dark`
        : isDark
          ? t`System · Dark`
          : t`System · Light`;

  const appearanceTitle =
    appearanceMode === "SYSTEM"
      ? t`Viewers follow the device theme`
      : t`Viewers are locked to this theme`;

  return (
    <div
      className={cn(
        "border-border bg-card text-card-foreground flex flex-col overflow-hidden rounded-lg border shadow-sm",
        className,
      )}
    >
      <div className="border-border flex items-center justify-between gap-2 border-b px-3 py-2">
        <p className="text-foreground flex items-center gap-2 text-xs font-medium tracking-tight">
          {t`Preview`}
          <span
            className="border-border bg-muted text-muted-foreground rounded-full border px-1.5 py-0.5 text-[10px] font-medium"
            title={appearanceTitle}
          >
            {appearanceLabel}
          </span>
        </p>
        <div
          role="tablist"
          aria-label={t`Preview surface`}
          className="bg-muted inline-flex items-center rounded-lg p-0.5"
        >
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={cn(
                "focus-visible:ring-ring inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-1 focus-visible:outline-none",
                tab === item.id
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="border-border bg-muted/60 flex items-center gap-2 border-b px-2.5 py-1.5">
        <div className="flex shrink-0 gap-1" aria-hidden>
          <span className="bg-border h-2 w-2 rounded-full" />
          <span className="bg-border h-2 w-2 rounded-full" />
          <span className="bg-border h-2 w-2 rounded-full" />
        </div>
        <div className="text-muted-foreground border-border bg-background flex min-w-0 flex-1 items-center gap-1.5 rounded border px-2 py-0.5 text-[10px]">
          <span className="bg-success/15 text-success dark:text-success rounded px-1 text-[9px] font-medium">
            HTTPS
          </span>
          <span className="truncate">{address}</span>
        </div>
      </div>

      {/* Kit theme island (does not mutate <html>) */}
      <div
        className={cn(
          isDark ? "dark" : "light",
          "flex flex-1 flex-col overflow-auto",
          expanded ? "min-h-[420px] p-3" : "min-h-[360px] p-2.5",
        )}
        style={{ colorScheme: resolved }}
        data-preview-theme={resolved}
        data-preview-appearance={appearanceMode}
      >
        <div className="bg-muted/40 flex flex-1 flex-col">
          {tab === "auth" ? <AuthPreview title={authTitle} /> : null}
          {tab === "dataroom" ? (
            <DataroomPreview
              brandName={previewBrand.name}
              logoIcon={logoIcon}
              isProductFallback={previewBrand.isProductFallback}
              banner={resolveBannerDisplayUrl(values.banner) ?? undefined}
              showBanner={values.showBanner}
              showFolderTree={values.showFolderTree}
              layout={layout}
              layoutLabel={layoutLabel}
            />
          ) : null}
          {tab === "document" ? (
            <DocumentPreview
              brandName={previewBrand.name}
              logoIcon={logoIcon}
              isProductFallback={previewBrand.isProductFallback}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function PreviewLogo({
  brandName,
  logoIcon,
  isProductFallback,
}: {
  brandName: string | undefined;
  logoIcon: Icon | undefined;
  isProductFallback: boolean;
}) {
  if (isProductFallback) {
    return <ViewerBrandLockup product />;
  }
  return <ViewerBrandLockup name={brandName} icon={logoIcon} />;
}

function AuthPreview({ title }: { title: string }) {
  const { t } = useLingui();
  return (
    <div className="border-border bg-background text-foreground mx-auto flex min-h-[320px] w-full max-w-2xl flex-1 flex-col items-center justify-center overflow-hidden rounded-lg border px-4 py-8 shadow-sm">
      <div className="mx-auto flex w-full max-w-[220px] flex-col space-y-3 px-2">
        <h3 className="text-center text-sm leading-snug font-semibold tracking-tight">
          {title}
        </h3>
        <div>
          <label className="text-muted-foreground mb-1 block text-[11px] font-medium">
            {t`Email`}
          </label>
          <div className="border-border bg-card text-muted-foreground flex h-8 items-center rounded-md border px-2.5 text-xs">
            name@company.com
          </div>
        </div>
        <button
          type="button"
          className="bg-primary text-primary-foreground w-full rounded-md py-2 text-xs font-semibold"
        >
          {t`Continue`}
        </button>
        <p className="text-muted-foreground text-center text-[10px]">
          {t`Protected by Hvelv`}
        </p>
      </div>
    </div>
  );
}

function ContentLayoutMock({ layout }: { layout: "TABLE" | "GALLERY" }) {
  const { t } = useLingui();
  const sampleFiles = SAMPLE_FILES.map((row) => ({
    name: t(row.name),
    meta: t(row.meta),
  }));
  if (layout === "GALLERY") {
    return (
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {sampleFiles.map((row) => (
          <div
            key={row.name}
            className="border-border overflow-hidden rounded-md border"
          >
            <div className="bg-muted aspect-[4/3]" />
            <div className="px-1.5 py-1">
              <p className="text-foreground truncate text-[10px] font-medium">
                {row.name}
              </p>
              <p className="text-muted-foreground text-[9px]">{row.meta}</p>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="border-border overflow-hidden rounded-md border">
      <div className="border-border bg-muted text-muted-foreground grid grid-cols-[1fr_auto] gap-2 border-b px-2 py-1 text-[9px] font-semibold tracking-wide uppercase">
        <span>{t`Name`}</span>
        <span>{t`Size`}</span>
      </div>
      {sampleFiles.map((row) => (
        <div
          key={row.name}
          className="border-border grid grid-cols-[1fr_auto] items-center gap-2 border-b px-2 py-1.5 last:border-0"
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="bg-primary h-1 w-1 shrink-0 rounded-full" />
            <p className="text-foreground truncate text-[11px] font-medium">
              {row.name}
            </p>
          </div>
          <p className="text-muted-foreground text-[9px]">
            {row.meta.split(" · ").pop()}
          </p>
        </div>
      ))}
    </div>
  );
}

function DataroomPreview({
  brandName,
  logoIcon,
  isProductFallback,
  banner,
  showBanner,
  showFolderTree,
  layout,
  layoutLabel,
}: {
  brandName: string | undefined;
  logoIcon: Icon | undefined;
  isProductFallback: boolean;
  banner?: string | undefined;
  showBanner: boolean;
  showFolderTree: boolean;
  layout: "TABLE" | "GALLERY";
  layoutLabel: string;
}) {
  const { t } = useLingui();
  const [bannerFailed, setBannerFailed] = useState(false);
  const bannerSrc = banner?.trim() || "";

  const [prevBannerSrc, setPrevBannerSrc] = useState(bannerSrc);
  if (prevBannerSrc !== bannerSrc) {
    setPrevBannerSrc(bannerSrc);
    setBannerFailed(false);
  }
  const showBannerImg = showBanner && Boolean(bannerSrc) && !bannerFailed;
  return (
    <div className="border-border bg-background text-foreground mx-auto flex min-h-[320px] w-full max-w-2xl flex-1 flex-col overflow-hidden rounded-lg border shadow-sm">
      <div className="border-border flex items-center justify-between gap-2 border-b px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <PreviewLogo
            brandName={brandName}
            logoIcon={logoIcon}
            isProductFallback={isProductFallback}
          />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="bg-primary text-primary-foreground rounded px-2 py-0.5 text-[10px] font-semibold">
            {t`Download`}
          </span>
          <span className="border-border text-foreground rounded border px-2 py-0.5 text-[10px] font-medium">
            {t`Search`}
          </span>
        </div>
      </div>

      {showBanner ? (
        <div className="bg-background relative aspect-[4/1] max-h-28 w-full shrink-0 overflow-hidden">
          {showBannerImg ? (
            // eslint-disable-next-line @next/next/no-img-element -- tenant-hosted banner URL, not a static asset
            <img
              src={bannerSrc}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setBannerFailed(true)}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          ) : (
            <BannerDotsFallback
              idPrefix="brand-kit-preview-dots"
              fadeHeightClassName="h-6"
            />
          )}
        </div>
      ) : null}

      <div className="bg-background flex min-h-0 flex-1 flex-col">
        <div className="border-border text-muted-foreground flex items-center border-b text-[11px]">
          <span className="border-primary text-foreground border-b-2 px-2.5 py-1.5 font-semibold">
            {t`Content`}
          </span>
          <span className="px-2.5 py-1.5">{t`Downloads`}</span>
          <span className="ml-auto px-2.5 py-1.5 text-[10px]">
            {layoutLabel}
          </span>
        </div>

        <div className="flex min-h-0 flex-1">
          {showFolderTree ? (
            <div className="border-border bg-muted/50 text-muted-foreground w-28 shrink-0 border-r p-2 text-[10px]">
              <div className="mb-1.5 text-[9px] font-semibold tracking-wide uppercase">
                {t`Folders`}
              </div>
              <div className="space-y-1">
                <div className="bg-card text-foreground rounded px-1.5 py-0.5 font-medium shadow-sm">
                  {t`Overview`}
                </div>
                <div className="px-1.5 py-0.5">{t`Financials`}</div>
                <div className="px-1.5 py-0.5">{t`Legal`}</div>
              </div>
            </div>
          ) : null}
          <div className="bg-background min-w-0 flex-1 p-2">
            <ContentLayoutMock layout={layout} />
          </div>
        </div>
      </div>
    </div>
  );
}

function DocumentPreview({
  brandName,
  logoIcon,
  isProductFallback,
}: {
  brandName: string | undefined;
  logoIcon: Icon | undefined;
  isProductFallback: boolean;
}) {
  const { t } = useLingui();
  return (
    <div className="border-border bg-background text-foreground mx-auto flex min-h-[320px] w-full max-w-2xl flex-1 flex-col overflow-hidden rounded-lg border shadow-sm">
      <div className="border-border flex shrink-0 items-center justify-between gap-2 border-b px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <PreviewLogo
            brandName={brandName}
            logoIcon={logoIcon}
            isProductFallback={isProductFallback}
          />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="bg-primary text-primary-foreground rounded px-2 py-0.5 text-[10px] font-semibold">
            {t`Download`}
          </span>
          <span className="border-border text-foreground rounded border px-2 py-0.5 text-[10px] font-medium">
            {t`Search`}
          </span>
        </div>
      </div>
      <div className="bg-muted/50 flex min-h-0 flex-1 flex-col items-center gap-3 overflow-hidden p-4">
        <div className="border-border bg-card text-card-foreground w-full max-w-sm shrink-0 rounded-md border p-4 shadow-sm select-none">
          <div className="bg-muted mb-3 h-2.5 w-2/3 rounded" />
          <div className="space-y-1.5">
            <div className="bg-muted/80 h-1.5 w-full rounded" />
            <div className="bg-muted/80 h-1.5 w-full rounded" />
            <div className="bg-muted/80 h-1.5 w-5/6 rounded" />
            <div className="bg-muted/80 h-1.5 w-full rounded" />
            <div className="bg-muted/80 h-1.5 w-4/6 rounded" />
            <div className="bg-muted/80 h-1.5 w-full rounded" />
            <div className="bg-muted/80 h-1.5 w-3/6 rounded" />
          </div>
          <p className="text-muted-foreground mt-4 text-center text-[10px]">
            1
          </p>
        </div>
        <div
          aria-hidden
          className="border-border bg-card text-card-foreground h-[76px] w-full max-w-sm shrink-0 overflow-hidden rounded-md border p-4 pt-4 opacity-95 shadow-sm select-none"
        >
          <div className="bg-muted mb-3 h-2.5 w-1/2 rounded" />
          <div className="space-y-1.5">
            <div className="bg-muted/80 h-1.5 w-full rounded" />
            <div className="bg-muted/80 h-1.5 w-5/6 rounded" />
          </div>
        </div>
      </div>
    </div>
  );
}
