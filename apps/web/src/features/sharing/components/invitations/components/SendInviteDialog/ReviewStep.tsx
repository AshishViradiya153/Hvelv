"use client";

import * as React from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { UseFormReturn } from "react-hook-form";

import { FormControl, FormField, FormItem } from "@hvelv/ui/components/form";
import { Shield } from "@hvelv/ui/components/icons";
import { Label } from "@hvelv/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@hvelv/ui/components/radioGroup";
import { cn } from "@hvelv/ui/lib/utils";

import { DateTimeField } from "@/components/common/forms/DateTimeField";
import type { SendMode } from "@/features/sharing/shared/invitations/shared.ts";
import type { InviteValues } from "@/features/sharing/shared/invitations/templates/inviteForm.ts";

import {
  InviteSecuritySummary,
  StepSplit,
  type StepSplitHandleProps,
  type StepSplitPanelGroupProps,
} from "./SendInviteShared";
import { SEND_MODE_OPTIONS } from "./sendInviteSharedUtils";

interface ReviewStepProps {
  form: UseFormReturn<InviteValues>;
  values: InviteValues;
  isFormDisabled: boolean;
  isSubmitting: boolean;
  emailPreview: React.ReactNode;
  panelGroupProps: StepSplitPanelGroupProps;
  handleProps: StepSplitHandleProps;
  scheduleMinDate: Date;
  scheduleMaxDate: Date;
  scheduleTooFarError: string;
}

export function ReviewStep({
  form,
  values,
  isFormDisabled,
  isSubmitting,
  emailPreview,
  panelGroupProps,
  handleProps,
  scheduleMinDate,
  scheduleMaxDate,
  scheduleTooFarError,
}: ReviewStepProps) {
  const { t } = useLingui();

  return (
    <StepSplit
      preview={emailPreview}
      panelGroupProps={panelGroupProps}
      handleProps={handleProps}
    >
      <div className="border-border space-y-3 rounded-lg border p-4 text-sm">
        <div>
          <p className="text-muted-foreground text-xs font-medium">
            <Trans>Recipients</Trans>
          </p>
          <p className="text-foreground mt-1 font-medium">
            <Plural
              value={values.recipientEmails.length}
              one="# recipient"
              other="# recipients"
            />
          </p>
          <p className="text-muted-foreground mt-1 line-clamp-2 text-xs">
            {values.recipientEmails.join(", ")}
          </p>
        </div>
        <div className="bg-border h-px" />
        <div>
          <p className="text-muted-foreground text-xs font-medium">
            <Trans>Distribution</Trans>
          </p>
          <p className="text-foreground mt-1">
            {values.distributionMode === "PER_RECIPIENT_LINK" ? (
              <Trans>Unique link per recipient</Trans>
            ) : (
              <Trans>Single shared link</Trans>
            )}
          </p>
        </div>
        <div className="bg-border h-px" />
        <div className="flex gap-3">
          <Shield className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0 space-y-1">
            <p className="text-muted-foreground text-xs font-medium">
              <Trans>Access</Trans>
            </p>
            <InviteSecuritySummary
              distributionMode={values.distributionMode}
              restrictOnly={values.restrictOnly}
              recipientCount={values.recipientEmails.length}
            />
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <p className="text-foreground text-sm font-medium">
          <Trans>When to send</Trans>
        </p>
        <FormField
          control={form.control}
          name="sendMode"
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <RadioGroup
                  className="flex flex-col gap-2"
                  value={field.value}
                  onValueChange={(value) => {
                    const mode = value as SendMode;
                    field.onChange(mode);
                    if (mode === "schedule" && !form.getValues("scheduledAt")) {
                      form.setValue(
                        "scheduledAt",
                        scheduleMinDate.toISOString(),
                      );
                    }
                  }}
                  disabled={isSubmitting || isFormDisabled}
                >
                  {SEND_MODE_OPTIONS.map((option) => {
                    const id = `invite-send-mode-${option.value}`;
                    const selected = field.value === option.value;
                    return (
                      <div
                        key={option.value}
                        className={cn(
                          "flex items-start gap-3 rounded-lg border px-3 py-2.5",
                          selected
                            ? "border-primary bg-primary/5"
                            : "border-border",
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
                          <span className="flex items-center gap-2 text-sm font-medium">
                            <span className="text-muted-foreground">
                              {option.icon}
                            </span>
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
            </FormItem>
          )}
        />
        {values.sendMode === "schedule" ? (
          <DateTimeField
            control={form.control}
            name="scheduledAt"
            label={t`Send at`}
            description={t`Pick a time within the next 14 days. Invitations send automatically at that date and time.`}
            minDate={scheduleMinDate}
            maxDate={scheduleMaxDate}
            maxDateError={scheduleTooFarError}
            disabled={isSubmitting || isFormDisabled}
          />
        ) : null}
      </div>
    </StepSplit>
  );
}
