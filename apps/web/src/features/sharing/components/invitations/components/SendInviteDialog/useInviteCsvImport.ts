"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";
import type { UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import {
  MAX_CSV_BYTES,
  parseEmailsCsv,
} from "@hvelv/shared/lib/parseRecipientCsv";

import {
  mergeEmails,
  type InviteValues,
} from "@/features/sharing/shared/invitations/templates/inviteForm.ts";

export function useInviteCsvImport(form: UseFormReturn<InviteValues>) {
  const { t } = useLingui();

  return React.useCallback(
    async (file: File) => {
      const maxMb = Math.round(MAX_CSV_BYTES / (1024 * 1024));
      if (file.size > MAX_CSV_BYTES) {
        toast.error(t`CSV file is too large. Maximum size is ${maxMb} MB.`);
        return;
      }
      const text = await file.text();
      const result = parseEmailsCsv(text);
      if (result.emails.length === 0) {
        toast.error(t`No valid email addresses found in the CSV file.`);
        return;
      }

      const current = form.getValues("recipientEmails");
      form.setValue("recipientEmails", mergeEmails(current, result.emails), {
        shouldValidate: true,
      });

      const addedCount = result.emails.length;
      const usedEmailColumn = result.usedEmailColumn;
      const duplicateCount = result.duplicateCount;
      const invalidCellCount = result.invalidCellCount;
      const details: string[] = [];
      if (usedEmailColumn) {
        details.push(t`Used “${usedEmailColumn}” column`);
      }
      if (duplicateCount > 0) {
        details.push(t`${duplicateCount} duplicate(s) skipped`);
      }
      if (invalidCellCount > 0) {
        details.push(t`${invalidCellCount} invalid row(s) skipped`);
      }

      toast.success(
        t`Imported ${addedCount} recipient(s) from CSV`,
        details.length > 0 ? { description: details.join(" · ") } : undefined,
      );
    },
    [form, t],
  );
}
