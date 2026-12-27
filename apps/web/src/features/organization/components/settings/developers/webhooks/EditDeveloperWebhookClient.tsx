/* @license Enterprise */

"use client";

import { useCallback, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { ScaffoldContainer } from "@/components/layouts";
import { useOrg } from "@/features/organization";
import { DevLayout } from "@/features/organization/components/settings/developers/DevLayout";
import Deliveries from "@/features/organization/components/settings/developers/webhooks/Deliveries";
import Form from "@/features/organization/components/settings/developers/webhooks/Form";
import type { SubmitPayload } from "@/features/organization/components/settings/developers/webhooks/Form/types";
import useWebhook from "@/features/organization/hooks/webhooks/useWebhook";
import useWebhooks from "@/features/organization/hooks/webhooks/useWebhooks";
import { readErrorStatus, readRestErrorBody } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import { invalidateOrgUrls } from "@/lib/query/invalidation";
import { devWhUrl } from "@/lib/utils/routes/settingsRoutes";

export function EditDeveloperWebhookClient() {
  const { t } = useLingui();
  const params = useParams();
  const router = useRouter();

  const organizationSlug =
    typeof params["slug"] === "string" ? params["slug"] : "";
  const webhookId =
    typeof params["webhookId"] === "string" ? params["webhookId"] : "";
  const { organization } = useOrg();
  const organizationId = organization?.id;

  const {
    webhook,
    isPending,
    error,
    refetch: refetchWebhook,
  } = useWebhook({
    organizationSlug,
    organizationId,
    webhookId,
  });
  const { refetch: refetchWebhooks } = useWebhooks({
    organizationSlug,
    organizationId,
  });

  const belowForm = useMemo(
    () => (
      <Deliveries
        organizationSlug={organizationSlug}
        organizationId={organizationId}
        webhookId={webhookId}
      />
    ),
    [organizationSlug, organizationId, webhookId],
  );

  const onSave = useCallback(
    async (values: SubmitPayload) => {
      const targetChanged = webhook?.targetUrl !== values.targetUrl;
      const operationsChanged =
        webhook?.operations.join("\u0000") !== values.operations.join("\u0000");
      const reenable =
        Boolean(webhook?.disabledAt) && (targetChanged || operationsChanged);

      const saveOperation = (async () => {
        const response = await orgFetch(`/api/internal/webhooks/${webhookId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetUrl: values.targetUrl,
            description: values.description?.trim() ? values.description : null,
            secret: values.secret ? values.secret : undefined,
            customHeaders: values.customHeaders,
            operations: values.operations,
            ...(reenable ? { enabled: true } : {}),
          }),
        });

        if (!response.ok) {
          const body: unknown = await response.json().catch(() => null);
          throw new Error(
            readRestErrorBody(body, response.status, t`Failed to save webhook`)
              .message,
          );
        }
      })();
      toast.promise(saveOperation, {
        loading: t`Saving...`,
        success: t`Saved`,
        error: (e) =>
          e instanceof Error ? e.message : t`Failed to save webhook`,
      });

      try {
        await saveOperation;
      } catch {
        return;
      }
      await invalidateOrgUrls("/api/v1/webhooks", organizationSlug);

      await Promise.all([refetchWebhook(), refetchWebhooks()]);
      router.push(devWhUrl(organizationSlug));
    },
    [
      t,
      refetchWebhook,
      refetchWebhooks,
      router,
      organizationSlug,
      webhook,
      webhookId,
    ],
  );

  const onDelete = useCallback(async () => {
    const response = await orgFetch(`/api/internal/webhooks/${webhookId}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      throw new Error(
        readRestErrorBody(body, response.status, t`Failed to delete webhook`)
          .message,
      );
    }

    await invalidateOrgUrls("/api/v1/webhooks", organizationSlug);
    await refetchWebhooks();
  }, [webhookId, refetchWebhooks, t, organizationSlug]);

  const initialValues = useMemo(
    () =>
      webhook
        ? {
            targetUrl: webhook.targetUrl,
            description: webhook.description ?? undefined,
            operations: webhook.operations,
            hasSecret: webhook.hasSecret,
            customHeaderNames: webhook.customHeaderNames,
            consecutiveFailures: webhook.consecutiveFailures,
            disabledAt: webhook.disabledAt,
          }
        : undefined,
    [webhook],
  );

  if (error && readErrorStatus(error) !== 404 && !webhook) {
    return (
      <DevLayout slug={organizationSlug} tab="webhooks">
        <ScaffoldContainer size="small">
          <div className="border-border bg-muted/50 rounded-md border px-4 py-6 text-center text-sm">
            <p className="text-foreground font-medium">
              <Trans>Couldn&apos;t load this webhook.</Trans>
            </p>
            <p className="text-muted-foreground mt-1">
              <Trans>
                Only owners and admins can manage webhooks. Contact an owner if
                you expected this to work.
              </Trans>
            </p>
          </div>
        </ScaffoldContainer>
      </DevLayout>
    );
  }

  return (
    <Form
      mode="edit"
      organizationSlug={organizationSlug}
      title={t`Webhook`}
      subtitle={t`Manage endpoint details and event filters`}
      submitLabel={t`Save`}
      secretHelperText={t`Leave blank to keep the current secret. A new whsec_ secret rotates it; the old one keeps working for 24 hours.`}
      belowForm={belowForm}
      loading={isPending}
      notFound={!isPending && !webhook}
      initialValues={initialValues}
      onSubmit={onSave}
      onDelete={onDelete}
    />
  );
}
