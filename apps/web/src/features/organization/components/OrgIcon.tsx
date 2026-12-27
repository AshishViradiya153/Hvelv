"use client";

import * as React from "react";

import { cn } from "@hvelv/ui/lib/utils";

import {
  getOrgIconLetter,
  parseOrgIcon,
  type Icon,
} from "@/features/organization/shared/utils/orgIcon.ts";
import { getImageUrl } from "@/lib/storage/imageUrl";

type OrgIconSize = "xs" | "sm" | "md" | "lg" | "viewer";

const PX: Record<OrgIconSize, number> = {
  xs: 20,
  sm: 28,
  md: 32,
  lg: 64,
  viewer: 24,
};

const emojiSize: Record<OrgIconSize, string> = {
  xs: "text-base",
  sm: "text-xl",
  md: "text-2xl",
  lg: "text-5xl",
  viewer: "text-lg",
};

const letterSize: Record<OrgIconSize, string> = {
  xs: "text-xs",
  sm: "text-sm",
  md: "text-base",
  lg: "text-2xl",
  viewer: "text-sm",
};

const roundedBySize: Record<OrgIconSize, string> = {
  xs: "rounded-sm",
  sm: "rounded-sm",
  md: "rounded",
  lg: "rounded-lg",
  viewer: "rounded-sm",
};

interface OrgIconProps {
  name: string;
  logo?: string | null | undefined;
  size?: OrgIconSize | undefined;
  className?: string | undefined;
  active?: boolean | undefined;
  icon?: Icon | undefined;
  eager?: boolean | undefined;
}

function OrgIconGlyph({
  icon,
  size,
  eager,
  onImageError,
}: {
  icon: Icon;
  size: OrgIconSize;
  eager: boolean;
  onImageError: () => void;
}) {
  const px = PX[size];

  if (icon.type === "url") {
    const raw = icon.src.trim();
    const src = (raw && (getImageUrl(raw) || raw)) || "";
    if (!src) return null;

    return (
      // eslint-disable-next-line @next/next/no-img-element -- org logos are arbitrary hosted/data URLs
      <img
        src={src}
        alt=""
        width={px}
        height={px}
        onError={onImageError}
        className="pointer-events-none block h-full w-full object-contain"
        draggable={false}
        decoding="async"
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        referrerPolicy="no-referrer"
      />
    );
  }

  if (icon.type === "emoji") {
    return (
      <span
        className={cn(
          "font-emoji flex h-full w-full items-center justify-center leading-none select-none",
          emojiSize[size],
        )}
        aria-hidden
      >
        {icon.src}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "flex h-full w-full items-center justify-center leading-none font-semibold select-none",
        letterSize[size],
      )}
    >
      {getOrgIconLetter(icon.src)}
    </span>
  );
}

export function OrgIcon({
  name,
  logo = null,
  size = "sm",
  className,
  active = false,
  icon: iconProp,
  eager = false,
}: OrgIconProps) {
  const icon = iconProp ?? parseOrgIcon(logo, name);
  const [imageFailed, setImageFailed] = React.useState(false);

  const iconKey = `${icon.type}|${"src" in icon ? icon.src : ""}`;
  const [prevIconKey, setPrevIconKey] = React.useState(iconKey);
  if (iconKey !== prevIconKey) {
    setPrevIconKey(iconKey);
    setImageFailed(false);
  }
  const failed = imageFailed && icon.type === "url";
  const effectiveIcon: Icon = failed ? { type: "text", src: name } : icon;
  const isImage = effectiveIcon.type === "url";
  const isEmoji = effectiveIcon.type === "emoji";
  const px = PX[size];

  return (
    <span
      className={cn(
        "relative flex shrink-0 items-center justify-center select-none",
        roundedBySize[size],
        // Notion rule: emoji stays a bare glyph (no tile) to keep full optical
        // size; only letter fallbacks get the muted tile + hairline.
        isEmoji ? "bg-transparent" : null,
        isImage ? "overflow-hidden bg-white" : null,
        !isImage && !isEmoji
          ? "border-border bg-muted overflow-hidden border"
          : null,
        active && !isImage && "bg-foreground/10 text-foreground",
        className,
      )}
      style={{
        width: px,
        height: px,
        minWidth: px,
        minHeight: px,
      }}
      aria-hidden
    >
      <OrgIconGlyph
        icon={effectiveIcon}
        size={size}
        eager={eager}
        onImageError={() => setImageFailed(true)}
      />
    </span>
  );
}
