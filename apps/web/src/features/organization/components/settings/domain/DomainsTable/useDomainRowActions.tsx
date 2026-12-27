"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Archive, ArchiveRestore, Trash2 } from "@hvelv/ui/components/icons";

import type { DropdownOption } from "@/components/common/forms/DropdownSelect";
import type { Domain } from "@/features/organization/hooks/org/switcher/useDomains";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import { DOMAIN } from "@/lib/i18n/globalTerms";

interface DomainRowActionsOptions {
  onMutate: () => void;
}

export function useDomainRowActions({ onMutate }: DomainRowActionsOptions) {
  const { t } = useLingui();

  const rowActionOptions = useCallback(
    (domain: Domain): DropdownOption[] => {
      const opts: DropdownOption[] = [];
      if (!domain.primary && domain.verified) {
        opts.push({ value: "set-primary", label: t`Set as Primary` });
      }
      opts.push({ value: "edit", label: t`Edit` });
      opts.push({ type: "separator", id: `${domain.id}-sep-archive` });
      const archiveLabel = domain.archived ? t`Unarchive` : t`Archive`;
      opts.push({
        value: "archive",
        label: archiveLabel,
        icon: domain.archived ? (
          <ArchiveRestore className="h-4 w-4" />
        ) : (
          <Archive className="h-4 w-4" />
        ),
      });
      opts.push({ type: "separator", id: `${domain.id}-sep-delete` });
      opts.push({
        value: "delete",
        label: t`Delete`,
        icon: <Trash2 className="h-4 w-4" />,
        destructive: true,
      });
      return opts;
    },
    [t],
  );

  const setPrimary = useCallback(
    async (domain: Domain) => {
      if (!domain.verified) {
        toast.error(
          t`${DOMAIN} must be verified before it can be set as primary`,
        );
        return;
      }

      const promise = orgFetch(`/api/v1/domains/${domain.slug}/primary`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
      }).then(async (response) => {
        if (!response.ok) {
          const body: unknown = await response.json().catch(() => null);
          throw new Error(
            readRestErrorBody(
              body,
              response.status,
              t`Failed to set primary ${DOMAIN}`,
            ).message,
          );
        }
        onMutate();
      });

      toast.promise(promise, {
        loading: t`Setting primary ${DOMAIN}...`,
        success: t`Primary ${DOMAIN} updated`,
        error: (error: Error) =>
          error.message || t`Failed to set primary ${DOMAIN}`,
      });
    },
    [onMutate, t],
  );

  const archive = useCallback(
    async (domain: Domain, archived: boolean) => {
      const promise = orgFetch(`/api/v1/domains/${domain.slug}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ archived }),
      }).then(async (response) => {
        if (!response.ok) {
          const body: unknown = await response.json().catch(() => null);
          throw new Error(
            readRestErrorBody(
              body,
              response.status,
              t`Failed to update ${DOMAIN}`,
            ).message,
          );
        }
        onMutate();
      });

      const loadingMessage = archived
        ? t`Archiving ${DOMAIN}...`
        : t`Unarchiving ${DOMAIN}...`;
      const successMessage = archived
        ? t`${DOMAIN} archived successfully`
        : t`${DOMAIN} unarchived successfully`;

      toast.promise(promise, {
        loading: loadingMessage,
        success: successMessage,
        error: (error: Error) => error.message || t`Failed to update ${DOMAIN}`,
      });
    },
    [onMutate, t],
  );

  return { rowActionOptions, setPrimary, archive };
}
