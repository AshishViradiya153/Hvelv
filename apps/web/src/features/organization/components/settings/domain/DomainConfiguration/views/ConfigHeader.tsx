"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import {
  AlertCircle,
  CheckCircle2,
  RefreshCcw,
} from "@hvelv/ui/components/icons";

import type { DomainVerificationStatus } from "@/lib/api/handlers/domains/[domain]/verify/handlers";
import { DNS, DOMAIN } from "@/lib/i18n/globalTerms";

interface ConfigHeaderProps {
  status: DomainVerificationStatus;
  statusLabel: string;
  isFetching: boolean;
  onRefresh: () => void;
}

export function ConfigHeader({
  status,
  statusLabel,
  isFetching,
  onRefresh,
}: ConfigHeaderProps) {
  const { t } = useLingui();
  const isVerified = status === "Valid Configuration";

  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        {isVerified ? (
          <>
            <CheckCircle2 className="text-primary h-5 w-5" />
            <span className="font-medium">
              <Trans>{DOMAIN} Verified</Trans>
            </span>
          </>
        ) : (
          <>
            <AlertCircle className="text-warning h-5 w-5" />
            <span className="font-medium">
              <Trans>{DNS} Configuration Required</Trans>
            </span>
          </>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          tooltip={t`Refresh`}
          onClick={onRefresh}
          loading={isFetching}
          icon={<RefreshCcw className="h-4 w-4" />}
        />
        <Badge
          variant={
            isVerified
              ? "success"
              : status === "Pending Verification"
                ? "warning"
                : "destructive"
          }
        >
          {statusLabel}
        </Badge>
      </div>
    </div>
  );
}
