"use client";

import Link from "next/link";
import { useLingui } from "@lingui/react/macro";

import { PUBLIC_LANDING_URL } from "@hvelv/shared/lib/brand";
import { Logo } from "@hvelv/ui/components/logo";
import { cn } from "@hvelv/ui/lib/utils";

import { OrgIcon } from "@/features/organization/components/OrgIcon";
import type { Icon } from "@/features/organization/shared/utils/orgIcon.ts";

/** Same mark + name treatment as org chrome / brand settings. */
export const ORG_BRAND_ICON_SIZE = "md" as const;

const ORG_BRAND_NAME_CLASS =
  "text-foreground min-w-0 max-w-[160px] truncate text-sm sm:max-w-[240px]";

const VIEWER_BRAND_ICON_SIZE = "viewer" as const;

const VIEWER_BRAND_NAME_CLASS =
  "text-foreground min-w-0 max-w-[160px] truncate text-lg font-bold sm:max-w-[240px]";

type OrgBrandIconSize = "xs" | "sm" | "md" | "lg";

interface OrgBrandLockupProps {
  name: string;
  logo?: string | null | undefined;
  size?: OrgBrandIconSize | undefined;
  subtitle?: React.ReactNode | undefined;
  href?: string | undefined;
  nameHref?: string | undefined;
  className?: string | undefined;
}

function BrandFrame({
  href,
  label,
  className,
  children,
}: {
  href?: string | undefined;
  label?: string | undefined;
  className?: string | undefined;
  children: React.ReactNode;
}) {
  const frameClass = cn("flex min-w-0 items-center gap-2", className);
  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={frameClass}
        title={label}
        aria-label={label}
      >
        {children}
      </a>
    );
  }
  return (
    <div className={frameClass} title={label}>
      {children}
    </div>
  );
}

export function OrgBrandLockup({
  name,
  logo = null,
  size = ORG_BRAND_ICON_SIZE,
  subtitle,
  href,
  nameHref,
  className,
}: OrgBrandLockupProps) {
  const { t } = useLingui();
  const displayName = name.trim();

  const nameNode = displayName ? (
    nameHref && !href ? (
      <Link href={nameHref} className={ORG_BRAND_NAME_CLASS}>
        {displayName}
      </Link>
    ) : (
      <span className={ORG_BRAND_NAME_CLASS}>{displayName}</span>
    )
  ) : null;

  return (
    <BrandFrame
      href={href}
      label={displayName || undefined}
      className={className}
    >
      <OrgIcon name={displayName || t`Brand`} logo={logo} size={size} />
      {nameNode || subtitle ? (
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {nameNode}
          {subtitle ? (
            <span className="text-muted-foreground truncate text-xs leading-tight">
              {subtitle}
            </span>
          ) : null}
        </div>
      ) : null}
    </BrandFrame>
  );
}

interface ViewerBrandLockupProps {
  name?: string | undefined;
  icon?: Icon | undefined;
  product?: boolean | undefined;
  href?: string | undefined;
  label?: string | undefined;
}

/** Viewer header lockup; a custom logo+name is optically matched to the
 * product lockup at 24px. */
export function ViewerBrandLockup({
  name,
  icon,
  product = false,
  href,
  label,
}: ViewerBrandLockupProps) {
  const { t } = useLingui();
  if (product) {
    return (
      <BrandFrame
        href={href ?? PUBLIC_LANDING_URL}
        label={label?.trim() || "Hvelv"}
      >
        <Logo size="md" className="text-lg" />
      </BrandFrame>
    );
  }

  const displayName = name?.trim() || "";
  if (!icon && !displayName) return null;

  return (
    <BrandFrame href={href} label={label?.trim() || displayName || undefined}>
      <OrgIcon
        name={displayName || t`Brand`}
        icon={icon}
        size={VIEWER_BRAND_ICON_SIZE}
        eager
      />
      {displayName ? (
        <span className={VIEWER_BRAND_NAME_CLASS}>{displayName}</span>
      ) : null}
    </BrandFrame>
  );
}
