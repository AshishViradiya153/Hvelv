"use client";

import * as React from "react";
import { memo } from "react";

import { InfoIcon } from "@hvelv/ui/components/infoIcon";

const INFO_IMAGE_PATHS = {
  "logo%brandname": "/info/logo&BrandName.webp",
  "logo&brandname": "/info/logo&BrandName.webp",
  "logo%26brandname": "/info/logo&BrandName.webp",
  banner: "/info/banner.webp",
  authheader: "/info/authheader.webp",
} as const;

type InfoImageName = keyof typeof INFO_IMAGE_PATHS;

function getInfoImagePath(imageName: string): string | undefined {
  const normalizedName = imageName.toLowerCase();
  return normalizedName in INFO_IMAGE_PATHS
    ? INFO_IMAGE_PATHS[normalizedName as InfoImageName]
    : undefined;
}

interface InfoIconWithImageProps {
  content: string | React.ReactNode;
  /** Name under /public/info/, e.g. "banner", "authheader", "logo%brandname" (alias "logo&brandname"). */
  imageName?: string | undefined;
  /** Takes precedence over imageName. */
  image?: string | undefined;
  imageAlt?: string | undefined;
  className?: string | undefined;
  size?: number | undefined;
}

function InfoIconWithImageComponent({
  content,
  imageName,
  image: customImage,
  imageAlt,
  className,
  size,
}: InfoIconWithImageProps) {
  const imagePath = React.useMemo(() => {
    if (customImage) {
      return customImage;
    }
    if (imageName) {
      return getInfoImagePath(imageName);
    }
    return undefined;
  }, [customImage, imageName]);

  return (
    <InfoIcon
      content={content}
      image={imagePath}
      imageAlt={imageAlt}
      className={className}
      size={size}
    />
  );
}

export const InfoIconWithImage = memo(InfoIconWithImageComponent);
InfoIconWithImage.displayName = "InfoIconWithImage";
