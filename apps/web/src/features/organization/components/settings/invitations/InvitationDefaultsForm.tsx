/* @license Enterprise */

"use client";

import { useEffect, useMemo, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { asOrganizationId } from "@hvelv/shared/lib/ids";
import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Label } from "@hvelv/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@hvelv/ui/components/radioGroup";
import { cn } from "@hvelv/ui/lib/utils";

import { PowerIcon } from "@/features/billing";
import type { OrgInviteSettings } from "@/features/sharing/server";
import { updateInviteSettings } from "@/lib/actions/inviteTemplate";

import {
  useDistributionOptions,
  type DistributionMode,
} from "./useDistributionOptions";

interface InvitationDefaultsFormProps {
  organizationId: string;
  settings: OrgInviteSettings | null | undefined;
  loading: boolean;
  onSaved: () => void;
  locked?: boolean | undefined;
  guard?: ((onAllow: () => void) => void) | undefined;
}

function DistModeSettingsField({
  organizationId,
  defaultValue,
  onSaved,
  locked = false,
  guard,
  loading = false,
}: {
  organizationId: string;
  defaultValue: DistributionMode;
  onSaved: () => void;
  locked?: boolean | undefined;
  guard?: ((onAllow: () => void) => void) | undefined;
  loading?: boolean | undefined;
}) {
  const { t } = useLingui();
  const [isPending, startTransition] = useTransition();

  const schema = useMemo(
    () =>
      z.object({
        value: z.enum(["PER_RECIPIENT_LINK", "SINGLE_LINK"]),
      }),
    [],
  );

  const form = useForm<{ value: DistributionMode }>({
    resolver: zodResolver(schema),
    defaultValues: { value: defaultValue },
  });

  const { isDirty } = form.formState;

  useEffect(() => {
    if (!form.formState.isDirty) {
      form.reset({ value: defaultValue }, { keepDefaultValues: false });
    }
  }, [defaultValue, form]);

  const distributionOptions = useDistributionOptions();

  const handleSubmit = (data: { value: DistributionMode }) => {
    const save = () => {
      startTransition(async () => {
        const result = await updateInviteSettings({
          organizationId: asOrganizationId(organizationId),
          defaultDistributionMode: data.value,
        });
        if (!result.success) {
          toast.error(result.error);
          return;
        }
        toast.success(t`Settings updated successfully`);
        form.reset({ value: data.value }, { keepDefaultValues: false });
        onSaved();
      });
    };
    if (guard) {
      guard(save);
      return;
    }
    save();
  };

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">
          <Trans>Default distribution</Trans>
        </CardTitle>
        <CardDescription className="text-xs">
          <Trans>
            Pre-fill how links are shared when inviting contacts from a link.
            Recipients can still be changed per send.
          </Trans>
        </CardDescription>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleSubmit)}>
          <CardContent className="flex flex-col gap-y-2 border-b px-6 py-4 last:border-none">
            <FormField
              control={form.control}
              name="value"
              render={({ field }) => (
                <FormItem className="flex flex-col gap-2 md:grid md:grid-cols-12">
                  <div className="col-span-4 flex flex-col gap-2">
                    <FormLabel className="text-sm">
                      <Trans>Distribution mode</Trans>
                    </FormLabel>
                  </div>
                  <div className="col-span-8 flex flex-col gap-1">
                    {loading ? (
                      <RadioGroup
                        className="flex flex-col gap-2"
                        value=""
                        disabled
                        aria-busy="true"
                      >
                        {distributionOptions.map((option) => {
                          const id = `invite-distribution-loading-${option.value}`;
                          return (
                            <div
                              key={option.value}
                              className="border-border flex items-start gap-3 rounded-lg border px-3 py-2.5"
                            >
                              <RadioGroupItem
                                value={option.value}
                                id={id}
                                className="mt-0.5"
                              />
                              <Label
                                htmlFor={id}
                                className="min-w-0 flex-1 cursor-default space-y-0.5 font-normal"
                              >
                                <span className="text-sm font-medium">
                                  {option.title}
                                </span>
                                <p className="text-muted-foreground text-xs">
                                  {option.description}
                                </p>
                              </Label>
                            </div>
                          );
                        })}
                      </RadioGroup>
                    ) : (
                      <FormControl>
                        <RadioGroup
                          className="flex flex-col gap-2"
                          value={field.value}
                          onValueChange={field.onChange}
                          disabled={isPending}
                        >
                          {distributionOptions.map((option) => {
                            const id = `invite-distribution-${option.value}`;
                            const selected = field.value === option.value;
                            return (
                              <div
                                key={option.value}
                                className={cn(
                                  "flex items-start gap-3 rounded-lg border px-3 py-2.5",
                                  selected
                                    ? "border-primary bg-primary/5"
                                    : "border-border hover:bg-muted/50",
                                )}
                              >
                                <RadioGroupItem
                                  value={option.value}
                                  id={id}
                                  className="mt-0.5"
                                />
                                <Label
                                  htmlFor={id}
                                  className="min-w-0 flex-1 cursor-pointer space-y-0.5 font-normal"
                                >
                                  <span className="text-sm font-medium">
                                    {option.title}
                                  </span>
                                  <p className="text-muted-foreground text-xs">
                                    {option.description}
                                  </p>
                                </Label>
                              </div>
                            );
                          })}
                        </RadioGroup>
                      </FormControl>
                    )}
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />
          </CardContent>
          <CardFooter className="flex items-center justify-end space-x-2 px-6 py-2">
            <Button
              type="submit"
              disabled={isPending || (!locked && !isDirty)}
              loading={isPending}
              icon={locked ? <PowerIcon /> : undefined}
              text={isPending ? t`Saving` : t`Save changes`}
            />
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}

export function InvitationDefaultsForm({
  organizationId,
  settings,
  loading,
  onSaved,
  locked = false,
  guard,
}: InvitationDefaultsFormProps) {
  const distributionMode = settings?.defaultDistributionMode ?? "SINGLE_LINK";

  return (
    <DistModeSettingsField
      organizationId={organizationId}
      defaultValue={distributionMode}
      onSaved={onSaved}
      locked={locked}
      guard={guard}
      loading={loading}
    />
  );
}
