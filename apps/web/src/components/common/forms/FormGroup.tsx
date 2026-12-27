"use client";

import * as React from "react";
import { memo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { Hitbox } from "@hvelv/ui/components/hitbox";
import { ChevronDown, ChevronRight } from "@hvelv/ui/components/icons";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { cn } from "@hvelv/ui/lib/utils";

interface FormGroupProps {
  title: string;
  description?: string | undefined;
  titleHint?: string | undefined;
  children: React.ReactNode;
  className?: string | undefined;
  hideTitle?: boolean | undefined;
  collapsible?: boolean | undefined;
}

export const FormGroup = memo(function FormGroup({
  title,
  description,
  titleHint,
  children,
  className,
  hideTitle = false,
  collapsible = true,
}: FormGroupProps) {
  const { t } = useLingui();
  const [isExpandedState, setIsExpandedState] = useState(true);

  const isExpanded = hideTitle || !collapsible ? true : isExpandedState;

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!hideTitle && collapsible) {
      setIsExpandedState((prev) => !prev);
    }
  };

  return (
    <Card className={cn(className, hideTitle && "py-4!")}>
      {!hideTitle && (
        <CardHeader>
          <div className="flex items-center justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-center gap-1.5">
                <CardTitle className="text-sm font-medium tracking-tight">
                  {title}
                </CardTitle>

                {titleHint && (
                  <InfoIcon
                    content={titleHint}
                    size={13}
                    className="text-muted-foreground shrink-0"
                  />
                )}
              </div>

              {description && (
                <p className="text-muted-foreground text-xs leading-relaxed">
                  {description}
                </p>
              )}
            </div>
            {collapsible && (
              <Hitbox size="lg" position="all" radius="sm">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={handleToggle}
                  className={cn(
                    "p-0.5",
                    isExpanded
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground",
                  )}
                  aria-label={isExpanded ? t`Collapse` : t`Expand`}
                  icon={
                    isExpanded ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )
                  }
                />
              </Hitbox>
            )}
          </div>
        </CardHeader>
      )}
      {isExpanded && (
        <CardContent className={cn("flex flex-col gap-4", hideTitle && "px-4")}>
          {children}
        </CardContent>
      )}
    </Card>
  );
});
