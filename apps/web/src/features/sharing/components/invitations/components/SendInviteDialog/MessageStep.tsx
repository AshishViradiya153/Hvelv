"use client";

import * as React from "react";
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
import { InviteComposer } from "@hvelv/ui/components/inviteComposer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@hvelv/ui/components/select";
import { Switch } from "@hvelv/ui/components/switch";
import { cn } from "@hvelv/ui/lib/utils";

import { TemplateVarsHint } from "@/features/sharing/components/invitations/TemplateVarsHint";
import {
  applyVarsHtml,
  applyVarsText,
  MSG_MAX_LEN,
} from "@/features/sharing/shared/invitations/shared.ts";
import type { InviteValues } from "@/features/sharing/shared/invitations/templates/inviteForm.ts";
import type { InviteTemplate } from "@/lib/types/inviteTemplate";
import { sanitizeRichTextHtml } from "@/lib/utils/sanitizeRichTextHtml";

import {
  StepSplit,
  type StepSplitHandleProps,
  type StepSplitPanelGroupProps,
} from "./SendInviteShared";

interface MessageStepProps {
  form: UseFormReturn<InviteValues>;
  templates: InviteTemplate[];
  isFormDisabled: boolean;
  initialSubject: string;
  organizationName: string;
  contentLabel: string;
  messageCharCount: number;
  messageOverLimit: boolean;
  onCharacterCountChange: (count: number, isOverLimit: boolean) => void;
  emailPreview: React.ReactNode;
  panelGroupProps: StepSplitPanelGroupProps;
  handleProps: StepSplitHandleProps;
}

export function MessageStep({
  form,
  templates,
  isFormDisabled,
  initialSubject,
  organizationName,
  contentLabel,
  messageCharCount,
  messageOverLimit,
  onCharacterCountChange,
  emailPreview,
  panelGroupProps,
  handleProps,
}: MessageStepProps) {
  const { t } = useLingui();

  return (
    <StepSplit
      preview={emailPreview}
      panelGroupProps={panelGroupProps}
      handleProps={handleProps}
    >
      {templates.length > 0 ? (
        <FormField
          control={form.control}
          name="templateId"
          render={({ field }) => (
            <FormItem>
              <FormLabel htmlFor="invitation-template">
                <Trans>Template</Trans>
              </FormLabel>
              <Select
                value={field.value ?? "custom"}
                disabled={isFormDisabled}
                onValueChange={(value) => {
                  if (value === "custom") {
                    field.onChange(null);
                    form.setValue("subject", initialSubject);
                    form.setValue("customMessage", "");
                    return;
                  }
                  const template = templates.find((item) => item.id === value);
                  if (!template) return;
                  field.onChange(template.id);
                  form.setValue(
                    "subject",
                    applyVarsText(template.subject, {
                      organizationName,
                      contentName: contentLabel,
                    }),
                  );
                  // Escape variables, then sanitize: escaping stops tag injection but not a
                  // `javascript:` value inside a template author's <a href="{var}">.
                  form.setValue(
                    "customMessage",
                    sanitizeRichTextHtml(
                      applyVarsHtml(template.body, {
                        organizationName,
                        contentName: contentLabel,
                      }),
                    ),
                  );
                }}
              >
                <FormControl>
                  <SelectTrigger id="invitation-template">
                    <SelectValue placeholder={t`Custom message`} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="custom">
                    <Trans>Custom message</Trans>
                  </SelectItem>
                  {templates.map((template) => (
                    <SelectItem key={template.id} value={template.id}>
                      {template.name}
                      {template.isDefault ? ` (${t`default`})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormItem>
          )}
        />
      ) : null}

      <FormField
        control={form.control}
        name="subject"
        render={({ field }) => (
          <FormItem>
            <FormLabel htmlFor="subject">
              <Trans>Subject</Trans>
            </FormLabel>
            <FormControl>
              <Input
                id="subject"
                {...field}
                autoFocus={!isFormDisabled}
                disabled={isFormDisabled}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="customMessage"
        render={({ field }) => (
          <FormItem>
            <div className="flex items-center justify-between gap-2">
              <FormLabel htmlFor="message">
                <Trans>Personal message</Trans>
              </FormLabel>
              <span
                className={cn(
                  "text-xs",
                  messageOverLimit
                    ? "text-destructive"
                    : "text-muted-foreground",
                )}
              >
                {messageCharCount} / {MSG_MAX_LEN}
              </span>
            </div>
            <FormControl>
              <InviteComposer
                id="message"
                value={field.value}
                onChange={field.onChange}
                onCharacterCountChange={(count, isOverLimit) => {
                  onCharacterCountChange(count, isOverLimit);
                }}
                maxLength={MSG_MAX_LEN}
                placeholder={t`Add context for your recipients…`}
                editorAriaLabel={t`Personal message`}
                disabled={isFormDisabled}
              />
            </FormControl>
            <FormDescription className="text-muted-foreground">
              <TemplateVarsHint />
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="sendCopyToSender"
        render={({ field }) => (
          <FormItem className="border-border flex items-center justify-between gap-4 rounded-lg border px-4 py-3">
            <div className="space-y-0.5">
              <FormLabel
                htmlFor="send-copy-toggle"
                className="text-sm font-medium"
              >
                <Trans>Send me a copy</Trans>
              </FormLabel>
              <FormDescription className="text-muted-foreground text-xs">
                <Trans>Receive the same invitation in your inbox</Trans>
              </FormDescription>
            </div>
            <FormControl>
              <Switch
                id="send-copy-toggle"
                checked={field.value}
                disabled={isFormDisabled}
                onCheckedChange={field.onChange}
              />
            </FormControl>
          </FormItem>
        )}
      />
    </StepSplit>
  );
}
