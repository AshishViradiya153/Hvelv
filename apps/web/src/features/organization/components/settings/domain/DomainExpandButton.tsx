"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Hitbox } from "@hvelv/ui/components/hitbox";
import { ChevronDown, ChevronRight } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import type { Domain } from "@/features/organization/hooks/org/switcher/useDomains";

import { useDomainVerification } from "./useDomainVerification";

interface DomainExpandButtonProps {
  domain: Domain;
  organizationSlug: string;
  isExpanded: boolean;
  onToggle: () => void;
}

export function DomainExpandButton({
  domain,
  organizationSlug,
  isExpanded,
  onToggle,
}: DomainExpandButtonProps) {
  const { t } = useLingui();
  const { data: verification } = useDomainVerification({
    domain,
    organizationSlug,
    // Only the expanded row needs the upstream status (for the alert dot);
    // collapsed rows must not issue one Vercel-backed GET each.
    enabled: isExpanded,
  });

  const isInvalid =
    verification &&
    !["Valid Configuration", "Pending Verification"].includes(
      verification.status,
    );

  return (
    <Hitbox size="sm" position="all" radius="md" className="cursor-pointer">
      <Button
        variant="ghost"
        size="icon"
        className={cn(
          "data-[state=open]:bg-accent data-[state=open]:text-accent-foreground relative h-8 w-8",
        )}
        tooltip={
          isExpanded ? t`Hide DNS Configuration` : t`Show DNS Configuration`
        }
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        data-state={isExpanded ? "open" : "closed"}
        icon={
          <div className="relative">
            {isExpanded ? (
              <ChevronDown className={cn("h-4 w-4")} />
            ) : (
              <ChevronRight className={cn("h-4 w-4")} />
            )}
            {isInvalid && (
              <div className="bg-destructive absolute -top-px -right-px h-[5px] w-[5px] rounded-full">
                <div className="ring-destructive/30 h-full w-full animate-pulse rounded-full ring-2" />
              </div>
            )}
          </div>
        }
      />
    </Hitbox>
  );
}
