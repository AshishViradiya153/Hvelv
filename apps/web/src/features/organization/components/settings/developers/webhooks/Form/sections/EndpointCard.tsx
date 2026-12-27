"use client";

import { useCallback } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useWatch } from "react-hook-form";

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
import { Trash2 } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";
import { Textarea } from "@hvelv/ui/components/textarea";

import type { WebhookHeaderRow } from "../types";
import type { useWebhookForm } from "../useWebhookForm";

type WebhookForm = ReturnType<typeof useWebhookForm>;

function HeadersEditor({
  form,
  isLoading,
}: {
  form: WebhookForm["form"];
  isLoading: boolean;
}) {
  const { t } = useLingui();
  const headers = useWatch({ control: form.control, name: "customHeaders" });
  const rows: WebhookHeaderRow[] =
    isLoading && headers.length === 0
      ? [{ name: "", value: "", clientKey: "loading" }]
      : headers;

  const setHeaders = useCallback(
    (next: WebhookHeaderRow[]) => {
      form.setValue("customHeaders", next, {
        shouldValidate: true,
        shouldDirty: true,
      });
    },
    [form],
  );

  return (
    <div className="space-y-2" aria-busy={isLoading || undefined}>
      <Label>
        <Trans>Custom headers (optional)</Trans>
      </Label>
      <p className="text-muted-foreground text-xs">
        <Trans>
          Values are encrypted and can't be viewed after saving. Enter a new
          value to replace one.
        </Trans>
      </p>
      {rows.map((row, index) => (
        <div
          key={row.clientKey ?? `${row.name}-${index}`}
          className="flex gap-2"
        >
          <Input
            value={row.name}
            placeholder={t`Name`}
            autoComplete="off"
            aria-label={t`Header name`}
            readOnly={row.stored}
            disabled={isLoading}
            onChange={(e) => {
              const next = headers.slice();
              next[index] = { ...row, name: e.target.value };
              setHeaders(next);
            }}
          />
          <Input
            value={row.value}
            placeholder={row.stored ? t`Saved, leave blank to keep` : t`Value`}
            autoComplete="off"
            aria-label={t`Header value`}
            disabled={isLoading}
            onChange={(e) => {
              const next = headers.slice();
              next[index] = { ...row, value: e.target.value };
              setHeaders(next);
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            tooltip={t`Remove`}
            disabled={isLoading}
            onClick={() => setHeaders(headers.filter((_, i) => i !== index))}
            icon={<Trash2 className="h-4 w-4" />}
          />
        </div>
      ))}
      <Button
        type="button"
        variant="secondary"
        disabled={isLoading}
        onClick={() =>
          setHeaders([
            ...headers,
            { name: "", value: "", clientKey: crypto.randomUUID() },
          ])
        }
        text={t`Add header`}
      />
    </div>
  );
}

export function EndpointCard({
  form,
  isLoading = false,
}: {
  form: WebhookForm["form"];
  isLoading?: boolean | undefined;
}) {
  const { t } = useLingui();

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">
          <Trans>Endpoint</Trans>
        </CardTitle>
        <CardDescription className="text-xs">
          <Trans>
            We will POST a notification for each selected event in{" "}
            <code>application/json</code> format
          </Trans>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 px-6 py-4">
        <FormField
          control={form.control}
          name="targetUrl"
          render={({ field }) => (
            <FormItem aria-busy={isLoading || undefined}>
              <FormLabel>
                <Trans>Endpoint URL</Trans>
              </FormLabel>
              <FormControl>
                <Input
                  {...field}
                  placeholder={t`https://example.com/webhook`}
                  autoComplete="off"
                  inputMode="url"
                  disabled={isLoading}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem aria-busy={isLoading || undefined}>
              <FormLabel>
                <Trans>Description (optional)</Trans>
              </FormLabel>
              <FormControl>
                <Textarea
                  {...field}
                  value={field.value ?? ""}
                  placeholder={t`What is this webhook used for?`}
                  rows={3}
                  disabled={isLoading}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <HeadersEditor form={form} isLoading={isLoading} />
      </CardContent>
    </Card>
  );
}
