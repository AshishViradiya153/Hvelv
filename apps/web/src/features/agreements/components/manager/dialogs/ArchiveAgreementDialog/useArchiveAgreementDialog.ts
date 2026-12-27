"use client";

import * as React from "react";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

import { useAgreementsPicker } from "@/features/content";
import { archiveAgreement } from "@/lib/actions/agreement";
import {
  invalidateOrgDocs,
  invalidateOrgLinks,
} from "@/lib/query/invalidation";

export function createArchiveAgreementSchema(
  replacementRequiredMessage: string,
) {
  return z
    .object({
      action: z.enum(["replace", "disable", "remove"]),
      replacementDocumentId: z.string().optional(),
    })
    .refine(
      (data) => {
        if (data.action === "replace") {
          return !!data.replacementDocumentId;
        }
        return true;
      },
      {
        error: replacementRequiredMessage,
        path: ["replacementDocumentId"],
      },
    );
}

export type ArchiveAgreementValues = z.infer<
  ReturnType<typeof createArchiveAgreementSchema>
>;

interface ArchiveDialogOptions {
  isOpen: boolean;
  onClose: () => void;
  documentId: string;
  affectedLinksCount: number;
  organizationSlug: string;
  organizationId: string;
  onSuccess?: (() => void) | undefined;
}

export function useArchiveAgreementDialog({
  isOpen,
  onClose,
  documentId,
  affectedLinksCount,
  organizationSlug,
  organizationId,
  onSuccess,
}: ArchiveDialogOptions) {
  const { t, i18n } = useLingui();
  const [isArchiving, setIsArchiving] = useState(false);

  const archiveAgreementSchema = React.useMemo(
    () =>
      createArchiveAgreementSchema(t`Please select a replacement agreement`),
    [t],
  );

  const form = useForm<ArchiveAgreementValues>({
    resolver: zodResolver(archiveAgreementSchema),
    defaultValues: {
      // Safest default: keep links protected behind a replacement instead
      // of silently stripping the agreement requirement.
      action: "replace",
      replacementDocumentId: undefined,
    },
  });

  const replacementId = form.watch("replacementDocumentId");
  const { agreements, search, setSearch } = useAgreementsPicker(
    organizationSlug,
    isOpen,
    organizationId,
    replacementId ? [replacementId] : undefined,
  );

  const availableAgreements = React.useMemo(
    () => agreements.filter((agreement) => agreement.id !== documentId),
    [agreements, documentId],
  );

  const selectedAction = form.watch("action");

  React.useEffect(() => {
    if (isOpen) {
      form.reset({
        action: "replace",
        replacementDocumentId: undefined,
      });
    }
  }, [isOpen, form]);

  const handleArchive = async (values: ArchiveAgreementValues) => {
    setIsArchiving(true);

    toast.promise(
      archiveAgreement({
        documentId,
        organizationId,
        replacementDocumentId:
          values.action === "replace"
            ? values.replacementDocumentId
            : undefined,
        disableLinks: values.action === "disable",
      })
        .then(async (result) => {
          if (!result.success) {
            throw new Error(result.error || t`Failed to archive agreement`);
          }
          await invalidateOrgLinks(organizationSlug);
          await invalidateOrgDocs(organizationSlug);
          onSuccess?.();
          onClose();
          return result;
        })
        .finally(() => {
          setIsArchiving(false);
        }),
      {
        loading: t`Archiving agreement...`,
        success: `${t`Agreement archived successfully.`} ${i18n._(
          plural(affectedLinksCount, {
            one: "# link affected",
            other: "# links affected",
          }),
        )}`,
        error: (err) =>
          err instanceof Error ? err.message : t`Failed to archive agreement`,
      },
    );
  };

  const handleClose = () => {
    if (!isArchiving) {
      form.reset({
        action: "replace",
        replacementDocumentId: undefined,
      });
      onClose();
    }
  };

  return {
    t,
    isArchiving,
    availableAgreements,
    form,
    agreementSearch: search,
    setAgreementSearch: setSearch,
    selectedAction,
    handleArchive,
    handleClose,
  };
}
