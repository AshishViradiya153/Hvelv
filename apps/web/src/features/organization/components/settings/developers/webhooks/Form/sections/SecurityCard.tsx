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
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Input } from "@hvelv/ui/components/input";

import { UiIconCopy } from "@/components/common/icons/webhookIcons";

import type { useWebhookForm } from "../useWebhookForm";

type WebhookForm = ReturnType<typeof useWebhookForm>;

interface SecurityCardProps {
  form: WebhookForm["form"];
  mode: "create" | "edit";
  hasSecret: boolean;
  secretHelperText: string;
  copySecret: WebhookForm["copySecret"];
  isLoading?: boolean | undefined;
}

export function SecurityCard({
  form,
  mode,
  hasSecret,
  secretHelperText,
  copySecret,
  isLoading = false,
}: SecurityCardProps) {
  const { t } = useLingui();

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">
          <Trans>Security</Trans>
        </CardTitle>
        <CardDescription className="text-xs">
          <Trans>Set or rotate the secret used to sign webhook payloads.</Trans>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 px-6 py-4">
        <FormField
          control={form.control}
          name="secret"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center gap-1.5">
                <FormLabel>
                  <Trans>Secret</Trans>
                </FormLabel>
                <InfoIcon size={14} content={secretHelperText} />
              </div>
              <FormControl>
                <div className="flex gap-2" aria-busy={isLoading || undefined}>
                  <div className="relative w-full">
                    <Input
                      {...field}
                      type="text"
                      autoComplete="off"
                      className="font-mono"
                      placeholder={
                        mode === "edit" && hasSecret
                          ? t`Secret is set (enter a new one to rotate)`
                          : t`Leave blank to generate a secret`
                      }
                      disabled={isLoading}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    tooltip={t`Copy secret`}
                    disabled={isLoading}
                    onClick={copySecret}
                    icon={<UiIconCopy className="h-4 w-4" />}
                  />
                </div>
              </FormControl>
              <div className="text-muted-foreground text-xs">
                {secretHelperText}
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
      </CardContent>
    </Card>
  );
}
