"use client";

import { Trans, useLingui } from "@lingui/react/macro";
import type { UseFormReturn } from "react-hook-form";

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";
import {
  RecipientComposer,
  type RecipientComposerHandle,
} from "@hvelv/ui/components/recipientComposer";
import { Switch } from "@hvelv/ui/components/switch";

import {
  mergeEmails,
  type InviteValues,
} from "@/features/sharing/shared/invitations/templates/inviteForm.ts";

import { RecipientSources } from "../RecipientSources";

interface RecipientsStepProps {
  form: UseFormReturn<InviteValues>;
  isFormDisabled: boolean;
  recipientComposerRef: React.RefObject<RecipientComposerHandle | null>;
  organizationSlug: string;
  organizationId: string;
  linkId: string;
  distributionMode: InviteValues["distributionMode"];
  restrictForced?: boolean | undefined;
  onCsvImport: (file: File) => void;
}

export function RecipientsStep({
  form,
  isFormDisabled,
  recipientComposerRef,
  organizationSlug,
  organizationId,
  linkId,
  distributionMode,
  restrictForced = false,
  onCsvImport,
}: RecipientsStepProps) {
  const { t } = useLingui();

  return (
    <div className="space-y-4">
      <FormField
        control={form.control}
        name="recipientEmails"
        render={({ field }) => (
          <FormItem>
            <div className="flex items-center justify-between gap-2">
              <Label
                htmlFor="invitation-recipients"
                className="text-foreground text-sm font-medium"
              >
                <Trans>Recipients</Trans>
              </Label>
              <label
                htmlFor="csv-import"
                className="text-muted-foreground hover:text-foreground focus-within:ring-ring shrink-0 cursor-pointer rounded text-xs transition-colors focus-within:ring-2 focus-within:outline-none"
              >
                <Trans>Import CSV</Trans>
                <Input
                  id="csv-import"
                  type="file"
                  accept=".csv,.txt,text/csv,text/plain"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    void onCsvImport(file);
                  }}
                />
              </label>
            </div>
            <RecipientComposer
              ref={recipientComposerRef}
              id="invitation-recipients"
              value={field.value}
              onChange={field.onChange}
              placeholder={t`Add email addresses…`}
              hint={t`Drag & drop CSV/TXT file or click Import`}
              autoFocus={!isFormDisabled}
              disabled={isFormDisabled}
              editorAriaLabel={t`Recipients`}
            />
            <FormMessage />
          </FormItem>
        )}
      />

      <RecipientSources
        organizationSlug={organizationSlug}
        organizationId={organizationId}
        linkId={linkId}
        enabled={!isFormDisabled}
        onAddEmails={(emails) => {
          const current = form.getValues("recipientEmails");
          form.setValue("recipientEmails", mergeEmails(current, emails), {
            shouldValidate: true,
          });
        }}
      />

      <div className="flex flex-col gap-3">
        <FormField
          control={form.control}
          name="distributionMode"
          render={({ field }) => (
            <FormItem className="flex items-center justify-end gap-2 space-y-0">
              <FormLabel
                htmlFor="unique-link-toggle"
                className="text-muted-foreground text-xs font-normal"
              >
                <Trans>Unique link per recipient</Trans>
              </FormLabel>
              <FormControl>
                <Switch
                  id="unique-link-toggle"
                  checked={field.value === "PER_RECIPIENT_LINK"}
                  disabled={isFormDisabled}
                  onCheckedChange={(checked) =>
                    field.onChange(
                      checked ? "PER_RECIPIENT_LINK" : "SINGLE_LINK",
                    )
                  }
                />
              </FormControl>
            </FormItem>
          )}
        />

        {distributionMode === "SINGLE_LINK" && restrictForced ? (
          <div className="border-border flex items-start justify-between gap-4 rounded-lg border px-4 py-3">
            <div className="space-y-1">
              <Label className="text-sm font-medium">
                <Trans>Restrict to recipients only</Trans>
              </Label>
              <p className="text-muted-foreground text-xs">
                <Trans>
                  Always on for this link type. Only people you email can open
                  this link. Their emails replace the allow list and require a
                  verification code.
                </Trans>
              </p>
            </div>
            <Switch id="restrict-only-toggle" checked disabled />
          </div>
        ) : distributionMode === "SINGLE_LINK" ? (
          <FormField
            control={form.control}
            name="restrictOnly"
            render={({ field }) => (
              <FormItem className="border-border flex items-start justify-between gap-4 rounded-lg border px-4 py-3">
                <div className="space-y-1">
                  <FormLabel
                    htmlFor="restrict-only-toggle"
                    className="text-sm font-medium"
                  >
                    <Trans>Restrict to recipients only</Trans>
                  </FormLabel>
                  <FormDescription className="text-muted-foreground text-xs">
                    <Trans>
                      Only people you email can open this link. Their emails
                      replace the allow list and require a verification code.
                    </Trans>
                  </FormDescription>
                </div>
                <FormControl>
                  <Switch
                    id="restrict-only-toggle"
                    checked={field.value}
                    disabled={isFormDisabled}
                    onCheckedChange={field.onChange}
                  />
                </FormControl>
              </FormItem>
            )}
          />
        ) : null}
      </div>
    </div>
  );
}
