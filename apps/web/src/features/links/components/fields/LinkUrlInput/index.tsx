"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import type { Control, FieldValues, Path } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";

import { PowerIcon, type FeatureLock } from "@/features/billing";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

import { DomainSelector } from "./DomainSelector";
import {
  ADD_DOMAIN_OPTION_VALUE,
  DEFAULT_APP_DOMAIN_VALUE,
  getAppDomainHostname,
  sanitizeKey,
  type Domain,
  type LinkUrlValues,
} from "./linkUrlValues";
import { useLinkUrlKeyCheck } from "./useLinkUrlKeyCheck";

interface LinkUrlInputProps<TValues extends FieldValues & LinkUrlValues> {
  control: Control<TValues>;
  organizationSlug: string;
  isPending: boolean;
  domains: Domain[];
  linkId?: string | undefined;
  lock?: FeatureLock | undefined;
  slugLock?: FeatureLock | undefined;
}

export function LinkUrlInput<TValues extends FieldValues & LinkUrlValues>({
  control,
  organizationSlug,
  isPending,
  domains,
  linkId,
  lock,
  slugLock,
}: LinkUrlInputProps<TValues>) {
  const { t } = useLingui();
  const router = useRouter();

  const {
    availableDomains,
    isCheckingKey,
    keyAvailability,
    showKeyStatus,
    shouldShowKeyStatus,
    resetKeyAvailability,
  } = useLinkUrlKeyCheck<TValues>({ control, linkId, domains });

  const appHostname = getAppDomainHostname();

  const goToDomains = () => {
    router.push(orgSettingsUrl(organizationSlug, "domain"));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>{t`Link URL`}</Label>
        <div className="flex items-center gap-2">
          {showKeyStatus &&
            shouldShowKeyStatus &&
            (keyAvailability.error ? (
              <p className="text-destructive text-xs">
                {keyAvailability.error}
              </p>
            ) : isCheckingKey ? (
              <p className="text-muted-foreground text-xs">
                {t`Checking availability...`}
              </p>
            ) : keyAvailability.available === false ? (
              <p className="text-destructive text-xs">
                {t`This key is already in use`}
              </p>
            ) : keyAvailability.available === true ? (
              <p className="text-success dark:text-success text-xs">
                {t`✓ Available`}
              </p>
            ) : (
              <p className="text-muted-foreground text-xs">
                {t`Format is valid`}
              </p>
            ))}
          <Link
            href={orgSettingsUrl(organizationSlug, "domain")}
            className="text-primary hover:text-primary/80 text-xs underline"
          >
            {t`Manage`}
          </Link>
        </div>
      </div>
      <div className="flex">
        <FormField
          control={control}
          name={"domainId" as Path<TValues>}
          render={({ field: domainField }) => (
            <FormItem className="m-0">
              <FormControl>
                <DomainSelector
                  value={domainField.value}
                  onValueChange={(value) =>
                    domainField.onChange(
                      // Explicit default-domain pick must clear (null),
                      // not read as untouched (undefined).
                      value === DEFAULT_APP_DOMAIN_VALUE ? null : value,
                    )
                  }
                  appDomainHostname={getAppDomainHostname()}
                  defaultAppDomainValue={DEFAULT_APP_DOMAIN_VALUE}
                  addDomainOptionValue={ADD_DOMAIN_OPTION_VALUE}
                  availableDomains={availableDomains}
                  lock={lock}
                  onAddDomainClick={
                    availableDomains.length === 0
                      ? () => {
                          if (lock?.locked) {
                            lock.guard(goToDomains);
                            return;
                          }
                          goToDomains();
                        }
                      : undefined
                  }
                  disabled={isPending || (lock != null && !lock.ready)}
                />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name={"key" as Path<TValues>}
          render={({ field }) => {
            const slugLocked = slugLock?.locked === true;
            const slugAwaiting = slugLock != null && !slugLock.ready;
            return (
              <FormItem className="m-0 flex-1">
                <FormControl>
                  <div
                    className={
                      slugLocked
                        ? "relative flex flex-1 cursor-pointer"
                        : "relative flex flex-1"
                    }
                    role={slugLocked ? "button" : undefined}
                    tabIndex={slugLocked ? 0 : undefined}
                    onClick={
                      slugLocked
                        ? (e) => {
                            e.preventDefault();
                            slugLock.guard(() => undefined);
                          }
                        : undefined
                    }
                    onKeyDown={
                      slugLocked
                        ? (e) => {
                            if (
                              e.key === "Enter" ||
                              e.key === " " ||
                              e.key === "Spacebar"
                            ) {
                              e.preventDefault();
                              slugLock.guard(() => undefined);
                            }
                          }
                        : undefined
                    }
                  >
                    <Input
                      {...field}
                      value={field.value || ""}
                      placeholder={t`Enter slug (optional)`}
                      disabled={isPending || slugLocked || slugAwaiting}
                      readOnly={slugLocked}
                      className={
                        slugLocked
                          ? "pointer-events-none rounded-l-none pr-8"
                          : "rounded-l-none"
                      }
                      onChange={(e) => {
                        if (slugLocked) {
                          slugLock.guard(() => undefined);
                          return;
                        }
                        const rawValue = e.target.value;
                        const sanitizedValue = sanitizeKey(rawValue);
                        field.onChange(sanitizedValue);
                        resetKeyAvailability();
                      }}
                    />
                    {slugLocked ? (
                      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2">
                        <PowerIcon className="text-primary size-3.5" />
                      </span>
                    ) : null}
                  </div>
                </FormControl>
              </FormItem>
            );
          }}
        />
      </div>
      <FormField
        control={control}
        name={"domainId" as Path<TValues>}
        render={() => <FormMessage />}
      />
      <FormField
        control={control}
        name={"key" as Path<TValues>}
        render={() => <FormMessage />}
      />
      <p className="text-muted-foreground text-xs">
        {t`Default is ${appHostname}. Leave the slug blank, or enter a custom URL endpoint.`}
      </p>
    </div>
  );
}
