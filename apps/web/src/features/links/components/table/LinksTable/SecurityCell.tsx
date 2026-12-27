"use client";

import { useLingui } from "@lingui/react/macro";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";

import type { Link } from "@/features/links/hooks/useLinks";

interface LinksTableSecurityCellProps {
  link: Link;
}

export function SecurityCell({ link }: LinksTableSecurityCellProps) {
  const { t } = useLingui();
  const features: string[] = [];
  if (link.emailProtected) features.push(t`Email`);
  if (link.hasPassword) features.push(t`Password`);
  if (link.enableScreenshotProtection) features.push(t`Screenshot`);
  if (link.enableScreenFencing) features.push(t`Screen Fencing`);
  if (link.enableWatermark) features.push(t`Watermark`);
  if (link.enableAgreement) features.push(t`Agreement`);

  if (features.length === 0) {
    return <span className="text-muted-foreground text-xs">{t`None`}</span>;
  }

  const maxVisible = 2;
  const visibleFeatures = features.slice(0, maxVisible);
  const remainingCount = features.length - maxVisible;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex flex-wrap gap-1">
          {visibleFeatures.map((feature) => (
            <span
              key={feature}
              className="bg-muted text-muted-foreground rounded px-2 py-0.5 text-xs"
            >
              {feature}
            </span>
          ))}
          {remainingCount > 0 && (
            <span className="bg-muted text-muted-foreground rounded px-2 py-0.5 text-xs">
              +{remainingCount}
            </span>
          )}
        </div>
      </TooltipTrigger>
      {features.length > maxVisible && (
        <TooltipContent>
          <div className="flex flex-col gap-1">
            <p className="text-muted-foreground mb-1 text-xs font-medium">
              {t`All security features:`}
            </p>
            <div className="flex flex-wrap gap-1">
              {features.map((feature) => (
                <span
                  key={feature}
                  className="bg-muted text-muted-foreground rounded px-2 py-0.5 text-xs"
                >
                  {feature}
                </span>
              ))}
            </div>
          </div>
        </TooltipContent>
      )}
    </Tooltip>
  );
}
