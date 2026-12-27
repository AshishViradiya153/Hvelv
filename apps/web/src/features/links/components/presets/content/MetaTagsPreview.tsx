"use client";

import NextImage from "next/image";
import { useLingui } from "@lingui/react/macro";

import { Card, CardContent } from "@hvelv/ui/components/card";
import { Linkedin } from "@hvelv/ui/components/icons";
import { XLogoIcon } from "@hvelv/ui/components/icons/XLogoIcon";

interface MetaTagsPreviewProps {
  title?: string | undefined;
  description?: string | undefined;
  image?: string | undefined;
  /** Real canonical URL when known; the hostname row is hidden otherwise. */
  url?: string | undefined;
}

function hostnameOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

export function MetaTagsPreview({
  title,
  description,
  image,
  url,
}: MetaTagsPreviewProps) {
  const { t } = useLingui();
  const displayTitle = title ?? t`Page Title`;
  const displayDescription =
    description ?? t`Page description that appears when sharing the link`;
  const hostname = hostnameOf(url);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-foreground mb-2 text-sm font-medium">
          {t`Social Media Preview`}
        </h3>
        <p className="text-muted-foreground mb-4 text-xs">
          {t`See how your link will appear when shared on different platforms`}
        </p>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="mb-3 flex items-center gap-2">
            <XLogoIcon className="text-muted-foreground h-4 w-4" />
            <span className="text-muted-foreground text-xs font-medium">
              {t`Twitter / X / Generic Link Preview`}
            </span>
          </div>
          <div className="space-y-3">
            {image ? (
              <div className="bg-muted relative aspect-[1.91/1] w-full overflow-hidden rounded-md border">
                <NextImage
                  src={image}
                  alt={displayTitle}
                  fill
                  className="object-cover"
                  unoptimized
                />
              </div>
            ) : (
              <div className="bg-muted flex aspect-[1.91/1] w-full items-center justify-center rounded-md border">
                <span className="text-muted-foreground text-xs">
                  {t`No image set`}
                </span>
              </div>
            )}
            <div className="space-y-1">
              <p className="text-foreground line-clamp-2 text-sm font-semibold">
                {displayTitle}
              </p>
              <p className="text-muted-foreground line-clamp-2 text-xs">
                {displayDescription}
              </p>
              {hostname ? (
                <p className="text-muted-foreground truncate text-xs">
                  {hostname}
                </p>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4">
          <div className="mb-3 flex items-center gap-2">
            <Linkedin className="text-muted-foreground h-4 w-4" />
            <span className="text-muted-foreground text-xs font-medium">
              {t`LinkedIn`}
            </span>
          </div>
          <div className="flex gap-3">
            {image ? (
              <div className="bg-muted relative h-24 w-24 shrink-0 overflow-hidden rounded-md border">
                <NextImage
                  src={image}
                  alt={displayTitle}
                  fill
                  className="object-cover"
                  unoptimized
                />
              </div>
            ) : (
              <div className="bg-muted flex h-24 w-24 shrink-0 items-center justify-center rounded-md border">
                <span className="text-muted-foreground text-xs">
                  {t`No image`}
                </span>
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-foreground line-clamp-2 text-sm font-semibold">
                {displayTitle}
              </p>
              <p className="text-muted-foreground line-clamp-2 text-xs">
                {displayDescription}
              </p>
              {hostname ? (
                <p className="text-muted-foreground truncate text-xs">
                  {hostname}
                </p>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
