/* @license Enterprise */

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { msg, plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";

import {
  detectBillingCurrency,
  privateS3PriceLabel,
  type BillingCurrency,
  type BillingInterval,
} from "@hvelv/stripe/catalog";
import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { Check } from "@hvelv/ui/components/icons";

import { BillingCurrencyToggle, BillingPeriodToggle } from "@/features/billing";
import {
  storageProviderOptions,
  useOrgSubscription,
} from "@/features/organization";
import { startNav } from "@/lib/navigation/navigationProgress";

import { useMessages } from "./hooks/useMessages";

const POINTS = [
  msg`New uploads go to your own S3-compatible bucket, scoped to your workspace`,
  msg`Credentials encrypted at rest and never sent back to the browser`,
  msg`We never scan, move, or delete your bucket or files`,
] as const;

interface Step6PrivateS3Props {
  storageSettingsUrl: string;
  onSkip: () => void;
}

export function Step6PrivateS3({
  storageSettingsUrl,
  onSkip,
}: Step6PrivateS3Props) {
  const { t, i18n } = useLingui();
  const messages = useMessages();
  const router = useRouter();
  const { subscription, privateS3 } = useOrgSubscription({
    accessOnly: true,
  });
  const [currency, setCurrency] = useState<BillingCurrency>(
    () =>
      privateS3?.currency ??
      (subscription?.currency === "eur" ? "eur" : detectBillingCurrency()),
  );
  const [interval, setInterval] = useState<BillingInterval>("month");
  const price = privateS3PriceLabel(currency, interval, i18n.locale);
  const providers = storageProviderOptions(t);
  const existingFiles = privateS3?.existingFiles ?? 0;
  const isTrial = subscription?.status === "trialing";

  const onContinue = () => {
    startNav();
    router.replace(storageSettingsUrl);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-foreground text-3xl font-semibold">
          {t`Your files, your bucket`}
        </h1>
        <p className="text-muted-foreground text-sm">
          {t`Add Private S3 storage to keep new uploads in your own S3-compatible bucket — available on every plan.`}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <BillingPeriodToggle
          interval={interval}
          onChange={setInterval}
          savingsPlacement="none"
        />
        <BillingCurrencyToggle currency={currency} onChange={setCurrency} />
      </div>

      <div className="space-y-1 text-center">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <p className="text-foreground text-2xl font-semibold tabular-nums">
            {price}
            <span className="text-muted-foreground text-sm font-normal">
              {" "}
              / {interval === "year" ? t`year` : t`month`}
            </span>
          </p>
          {interval === "year" ? (
            <Badge variant="success" size="xs">
              {t`2 months free`}
            </Badge>
          ) : null}
        </div>
        {isTrial ? (
          <p className="text-muted-foreground text-xs">
            {t`No charge during your trial — billing starts when your plan does.`}
          </p>
        ) : null}
      </div>

      <ul className="mx-auto max-w-md space-y-1.5">
        {POINTS.map((point) => (
          <li
            key={point.id}
            className="text-foreground flex items-start gap-2 text-xs"
          >
            <Check className="text-primary mt-0.5 h-4 w-4 shrink-0" />
            <span>{t(point)}</span>
          </li>
        ))}
      </ul>

      <div className="mx-auto max-w-md space-y-2">
        <p className="text-muted-foreground text-center text-xs font-medium">
          {t`Works with any S3-compatible provider`}
        </p>
        <div className="flex flex-wrap justify-center gap-1.5">
          {providers.map((provider) => (
            <Badge key={provider.value} variant="outline" size="xs">
              {provider.label}
            </Badge>
          ))}
        </div>
      </div>

      {existingFiles > 0 ? (
        <p className="text-muted-foreground mx-auto max-w-md text-center text-xs">
          {plural(existingFiles, {
            one: `You already have # file in Hvelv. We don't move files — download/export and remove it before connecting, then upload again (ZIP upload keeps your folder structure).`,
            other: `You already have # files in Hvelv. We don't move files — download/export and remove them before connecting, then upload again (ZIP upload keeps your folder structure).`,
          })}
        </p>
      ) : null}

      <div className="flex justify-center gap-3">
        <div>
          <Button
            type="button"
            onClick={onSkip}
            variant="ghost"
            className="text-muted-foreground"
            text={messages.skipForNow}
          />
        </div>
        <div>
          <Button onClick={onContinue} text={t`Set up Private S3 storage`} />
        </div>
      </div>
    </div>
  );
}
