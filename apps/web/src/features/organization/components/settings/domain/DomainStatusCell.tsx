"use client";

import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { AlertCircle, CheckCircle2, Clock } from "@hvelv/ui/components/icons";

import type { Domain } from "@/features/organization/hooks/org/switcher/useDomains";

import { useDomainVerification } from "./useDomainVerification";

interface DomainStatusCellProps {
  domain: Domain;
  organizationSlug: string;
  onToggle?: (() => void) | undefined;
}

// Verification API status discriminants (compared, never displayed as-is).
const VALID_CONFIGURATION_STATUS = "Valid Configuration";
const PENDING_VERIFICATION_STATUS = "Pending Verification";

export function DomainStatusCell({
  domain,
  organizationSlug,
  onToggle,
}: DomainStatusCellProps) {
  const { t } = useLingui();
  // Snapshot only: the list payload carries `verified`, and the expanded
  // configuration panel (same query key) fills in the detailed status. Fetching
  // here would issue one Vercel-backed GET per unverified row on every page.
  const { data } = useDomainVerification({
    domain,
    organizationSlug,
    enabled: false,
  });

  // The list snapshot is authoritative until a cached verification result
  // (from expanding or refreshing the row) refines the unverified case.
  const status = domain.verified
    ? VALID_CONFIGURATION_STATUS
    : (data?.status ?? PENDING_VERIFICATION_STATUS);

  const renderIcon = () => {
    if (status === VALID_CONFIGURATION_STATUS) {
      return <CheckCircle2 className="h-3 w-3 shrink-0" />;
    } else if (status === PENDING_VERIFICATION_STATUS) {
      return <Clock className="h-3 w-3 shrink-0" />;
    }
    return <AlertCircle className="h-3 w-3 shrink-0" />;
  };

  return (
    <Badge
      variant={
        status === VALID_CONFIGURATION_STATUS
          ? "success"
          : status === PENDING_VERIFICATION_STATUS
            ? "warning"
            : "destructive"
      }
      size="small"
      className="inline-flex cursor-pointer items-center transition-opacity hover:opacity-80"
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        onToggle?.();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        e.stopPropagation();
        onToggle?.();
      }}
    >
      <div className="flex items-center gap-1.5">
        {renderIcon()}
        <span className="whitespace-nowrap">
          {status === VALID_CONFIGURATION_STATUS
            ? t`Active`
            : status === PENDING_VERIFICATION_STATUS
              ? t`Pending`
              : t`Invalid`}
        </span>
      </div>
    </Badge>
  );
}
