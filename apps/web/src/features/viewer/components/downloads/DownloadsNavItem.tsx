"use client";

import { usePathname } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { Download } from "@hvelv/ui/components/icons";

import { ScopeNavItem } from "@/components/common/ScopeNavItem";
import {
  downloadsRootUrl,
  isDownloadsPathname,
} from "@/lib/utils/routes/dataroomRoutes";
import {
  getOrgDownloadsUrl,
  getPersonalDownloadsUrl,
  isOrgDownloadsPathname,
  isPersonalDownloadsPathname,
} from "@/lib/utils/routes/orgDocumentsRoutes";

import { useDownloadJobs, useOptionalDownloads } from "./DownloadProvider";
import { isDownloadActive } from "./types";

export function DownloadsNavItem({
  organizationSlug,
  dataroomId,
  space = "library",
  collapsed,
}: {
  organizationSlug: string;
  dataroomId?: string | null | undefined;
  space?: "library" | "personal" | undefined;
  collapsed?: boolean | undefined;
}) {
  const { t } = useLingui();
  const downloadsCtx = useOptionalDownloads();
  // The merged dock listing is capped org-wide: a room badge must count the
  // room's own rows (and personal its own space), not what of the org's first
  // page happens to be visible.
  const scopedJobs = useDownloadJobs({
    ...(dataroomId ? { dataroomId } : { space: "personal" as const }),
    enabled: Boolean(dataroomId) || space === "personal",
  });
  const activeCount =
    dataroomId || space === "personal"
      ? scopedJobs.downloads.filter(isDownloadActive).length
      : (downloadsCtx?.activeCount ?? 0);
  const pathname = usePathname();
  const href = dataroomId
    ? downloadsRootUrl(organizationSlug, dataroomId)
    : space === "personal"
      ? getPersonalDownloadsUrl(organizationSlug)
      : getOrgDownloadsUrl(organizationSlug);
  const active = dataroomId
    ? isDownloadsPathname(pathname)
    : space === "personal"
      ? isPersonalDownloadsPathname(pathname)
      : isOrgDownloadsPathname(pathname) &&
        !isPersonalDownloadsPathname(pathname);

  return (
    <ScopeNavItem
      href={href}
      label={t`Downloads`}
      icon={Download}
      active={active}
      collapsed={collapsed}
      badge={activeCount}
    />
  );
}
