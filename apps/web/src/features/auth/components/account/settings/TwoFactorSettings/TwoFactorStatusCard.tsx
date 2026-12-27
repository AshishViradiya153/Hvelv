"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { ShieldCheck } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";

interface TwoFactorStatusCardProps {
  flags: {
    twoFactorEnabled: boolean;
    hasCredential: boolean;
    isLoadingAccounts: boolean;
    isActionPending: boolean;
    isEnabling: boolean;
    isDisabling: boolean;
  };
  loadError: unknown;
  isLoading?: boolean | undefined;
  onEnable: () => void;
  onDisable: () => void;
  onRegenerate: () => void;
  onShowQr: () => void;
}

export function TwoFactorStatusCard({
  flags,
  loadError,
  isLoading = false,
  onEnable,
  onDisable,
  onRegenerate,
  onShowQr,
}: TwoFactorStatusCardProps) {
  const { t } = useLingui();
  const {
    twoFactorEnabled,
    hasCredential,
    isLoadingAccounts,
    isActionPending,
    isEnabling,
    isDisabling,
  } = flags;
  const isBusy = isLoading || isLoadingAccounts;

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">
          <Trans>Two-factor authentication</Trans>
        </CardTitle>
        <CardDescription className="text-xs">
          <Trans>Extra step after sign-in.</Trans>
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-y-6 border-b px-6 py-4 last:border-none">
        {loadError ? (
          <p className="text-destructive text-sm">
            {loadError instanceof Error
              ? loadError.message
              : t`Could not load account settings.`}
          </p>
        ) : (
          <div
            className="flex flex-col gap-2 md:grid md:grid-cols-12"
            aria-busy={isBusy || undefined}
          >
            <div className="col-span-4 flex flex-col gap-2">
              <span className="text-sm font-medium">
                <Trans>Status</Trans>
              </span>
              {isBusy ? (
                <Skeleton className="h-3 w-28" aria-hidden />
              ) : (
                <p className="text-muted-foreground text-xs">
                  {twoFactorEnabled ? (
                    <Trans>Required after sign-in.</Trans>
                  ) : (
                    <Trans>Not enabled.</Trans>
                  )}
                </p>
              )}
            </div>
            <div className="col-span-8 flex flex-col gap-3">
              {isBusy ? (
                <Skeleton className="h-4 w-24" aria-hidden />
              ) : (
                <div className="flex items-center gap-2 text-sm">
                  <ShieldCheck
                    className={
                      twoFactorEnabled
                        ? "text-primary h-4 w-4"
                        : "text-muted-foreground h-4 w-4"
                    }
                  />
                  {twoFactorEnabled ? (
                    <Trans>Enabled</Trans>
                  ) : (
                    <Trans>Disabled</Trans>
                  )}
                </div>
              )}

              {twoFactorEnabled ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBusy || isActionPending || !!loadError}
                    onClick={onShowQr}
                    text={t`Show QR`}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBusy || isActionPending || !!loadError}
                    onClick={onRegenerate}
                    text={t`New backup codes`}
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={isBusy || isActionPending || !!loadError}
                    loading={isDisabling}
                    onClick={onDisable}
                    text={t`Disable`}
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {!hasCredential && !isBusy ? (
                    <p className="text-muted-foreground text-xs leading-relaxed">
                      <Trans>No password - 2FA still works.</Trans>
                    </p>
                  ) : null}
                  <Button
                    type="button"
                    className="w-full"
                    disabled={isBusy || isEnabling || !!loadError}
                    loading={isEnabling}
                    onClick={onEnable}
                    text={t`Enable 2FA`}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
