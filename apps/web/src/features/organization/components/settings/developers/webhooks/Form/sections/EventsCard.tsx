"use client";

import { Trans } from "@lingui/react/macro";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { FormField, FormItem, FormMessage } from "@hvelv/ui/components/form";

import { SettingsDatabaseEventsForm } from "@/features/organization/components/settings/developers/SettingsDatabaseEventsForm";

import type { useWebhookForm } from "../useWebhookForm";

type WebhookForm = ReturnType<typeof useWebhookForm>;

interface EventsCardProps {
  form: WebhookForm["form"];
  operations: WebhookForm["operations"];
  updateOperation: WebhookForm["updateOperation"];
  removeOperation: WebhookForm["removeOperation"];
  isLoading?: boolean | undefined;
}

export function EventsCard({
  form,
  operations,
  updateOperation,
  removeOperation,
  isLoading = false,
}: EventsCardProps) {
  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">
          <Trans>Events</Trans>
        </CardTitle>
        <CardDescription className="text-xs">
          <Trans>Select the events you wish to send to this endpoint.</Trans>
        </CardDescription>
      </CardHeader>
      <CardContent
        className="space-y-4 px-6 py-4"
        aria-busy={isLoading || undefined}
      >
        <fieldset disabled={isLoading} className="contents">
          <FormField
            control={form.control}
            name="operations"
            render={() => (
              <FormItem>
                <SettingsDatabaseEventsForm
                  events={operations}
                  updateOperation={updateOperation}
                  removeOperation={removeOperation}
                />
                <FormMessage />
              </FormItem>
            )}
          />
        </fieldset>
      </CardContent>
    </Card>
  );
}
