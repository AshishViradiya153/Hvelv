"use client";

import { Trans } from "@lingui/react/macro";

import { Card, CardContent } from "@hvelv/ui/components/card";
import { AlertCircle } from "@hvelv/ui/components/icons";

import { DOMAIN } from "@/lib/i18n/globalTerms";

interface ErrorCardProps {
  isDomainNotFound: boolean;
  hasDomainJson: boolean;
}

export function ErrorCard({ isDomainNotFound, hasDomainJson }: ErrorCardProps) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-destructive flex items-center gap-2">
          <AlertCircle className="h-5 w-5" />
          <span className="font-medium">
            {isDomainNotFound ? (
              <Trans>{DOMAIN} not found</Trans>
            ) : (
              <Trans>Verification error</Trans>
            )}
          </span>
        </div>
        {hasDomainJson && (
          <p className="text-muted-foreground mt-2 text-sm">
            <Trans>
              Please check your {DOMAIN} configuration and try again.
            </Trans>
          </p>
        )}
      </CardContent>
    </Card>
  );
}
