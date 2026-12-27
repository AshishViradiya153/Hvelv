"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { Plus } from "@hvelv/ui/components/icons";

import { DeleteDialog } from "@/components/common/DeleteDialog";
import { ScaffoldContainer } from "@/components/layouts";
import { useAdvancedGate } from "@/features/billing";
import { CreateDialog } from "@/features/organization/components/settings/developers/api-keys/CreateDialog";
import { DevLayout } from "@/features/organization/components/settings/developers/DevLayout";
import { useOrg } from "@/features/organization/hooks/org/directory/useOrg";
import useApiKeys, { type ApiKey } from "@/hooks/query/api-keys/useApiKeys";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";

const KeyList = dynamic(() =>
  import("@/features/organization/components/settings/developers/api-keys/KeyList").then(
    (m) => ({
      default: m.KeyList,
    }),
  ),
);

export function ApiKeysPageClient({
  organizationSlug,
}: {
  organizationSlug: string;
}) {
  const { t } = useLingui();
  const { organization } = useOrg();
  const organizationId = organization?.id;

  const { keys, isPending, isFetching, error, refetch } = useApiKeys({
    organizationSlug,
    organizationId,
  });
  const gate = useAdvancedGate(organizationSlug, "apiKeys");
  const [createOpen, setCreateOpen] = useState(false);
  const [deleting, setDeleting] = useState<ApiKey | null>(null);

  const openCreate = useCallback(() => {
    setCreateOpen(true);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!deleting) return { success: false };
    try {
      const response = await orgFetch(`/api/v1/api-keys/${deleting.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        throw new Error(
          readRestErrorBody(body, response.status, t`Failed to delete API key`)
            .message,
        );
      }
      toast.success(t`API key deleted`);
      setDeleting(null);
      await refetch();
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof Error ? error.message : t`Failed to delete API key`,
      };
    }
  }, [deleting, refetch, t]);

  const newKeyButton = (
    <Button
      type="button"
      onClick={() => gate.guard(openCreate)}
      icon={<Plus className="h-4 w-4" />}
      text={t`New API key`}
    />
  );

  return (
    <DevLayout
      slug={organizationSlug}
      tab="api-keys"
      primaryActions={newKeyButton}
    >
      <ScaffoldContainer size="small">
        <KeyList
          keys={keys}
          isPending={isPending}
          isFetching={isFetching}
          error={error}
          onRetry={() => void refetch()}
          onDelete={setDeleting}
          emptyStateAction={newKeyButton}
        />
      </ScaffoldContainer>
      <CreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => refetch()}
      />
      {deleting ? (
        <DeleteDialog
          isOpen
          onClose={() => setDeleting(null)}
          title={t`Delete API key`}
          description={t`This permanently deletes the key. Integrations using it will fail with 401. This action cannot be undone.`}
          confirmText={t`Type "delete" to confirm.`}
          confirmWord={t`delete`}
          confirmLabel={t`Delete`}
          onConfirm={confirmDelete}
        />
      ) : null}
      {gate.LimitDialog}
    </DevLayout>
  );
}
