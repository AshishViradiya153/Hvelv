/* @license Enterprise */

"use client";

import { useCallback, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";
import * as z from "zod";

import Form from "@/features/organization/components/settings/developers/webhooks/Form";
import type { SubmitPayload } from "@/features/organization/components/settings/developers/webhooks/Form/types";
import { SecretDialog } from "@/features/organization/components/settings/developers/webhooks/SecretDialog";
import useWebhooks from "@/features/organization/hooks/webhooks/useWebhooks";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import { invalidateOrgUrls } from "@/lib/query/invalidation";
import { devWhUrl } from "@/lib/utils/routes/settingsRoutes";

const createdWebhookResponse = z.object({
  data: z.object({ secret: z.string().optional() }),
});

export function NewWebhookClient() {
  const { t } = useLingui();
  const params = useParams();
  const router = useRouter();
  const organizationSlug =
    typeof params["slug"] === "string" ? params["slug"] : "";
  const { refetch: refetchWebhooks } = useWebhooks({ organizationSlug });
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const requestRef = useRef<{ key: string; body: string } | null>(null);

  const handleCreate = useCallback(
    async (values: SubmitPayload) => {
      let generatedSecret: string | null = null;
      const readGeneratedSecret = (): string | null => generatedSecret;
      const createOperation = (async () => {
        const requestBody = JSON.stringify({
          targetUrl: values.targetUrl,
          description: values.description || undefined,
          secret: values.secret || undefined,
          customHeaders: values.customHeaders ?? undefined,
          operations: values.operations,
        });
        if (requestRef.current?.body !== requestBody) {
          requestRef.current = { key: crypto.randomUUID(), body: requestBody };
        }
        const response = await orgFetch(`/api/internal/webhooks`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": requestRef.current.key,
          },
          body: requestBody,
        });

        if (!response.ok) {
          const body: unknown = await response.json().catch(() => null);
          throw new Error(
            readRestErrorBody(
              body,
              response.status,
              t`Failed to create webhook`,
            ).message,
          );
        }

        const parsed = createdWebhookResponse.safeParse(
          await response.json().catch(() => null),
        );
        generatedSecret = parsed.success
          ? (parsed.data.data.secret ?? null)
          : null;
        if (
          !generatedSecret &&
          response.headers.get("Idempotency-Replayed") === "true"
        ) {
          throw new Error(
            t`This webhook was already created, but its secret cannot be shown again. Revoke it and create a new one.`,
          );
        }
      })();
      toast.promise(createOperation, {
        loading: t`Creating webhook...`,
        success: t`Webhook created`,
        error: (e) =>
          e instanceof Error ? e.message : t`Failed to create webhook`,
      });

      try {
        await createOperation;
      } catch {
        return;
      }
      await invalidateOrgUrls("/api/v1/webhooks", organizationSlug);

      const secretNow = readGeneratedSecret();
      if (secretNow) {
        setCreatedSecret(secretNow);
        return;
      }
      await refetchWebhooks().catch(() => {});
      router.push(devWhUrl(organizationSlug));
    },
    [organizationSlug, refetchWebhooks, router, t],
  );

  const finishCreate = useCallback(async () => {
    setCreatedSecret(null);
    await refetchWebhooks().catch(() => {});
    router.push(devWhUrl(organizationSlug));
  }, [organizationSlug, refetchWebhooks, router]);

  return (
    <>
      <Form
        mode="create"
        organizationSlug={organizationSlug}
        title={t`Create webhook`}
        subtitle={t`Establish an endpoint for notifications on asynchronous events`}
        submitLabel={t`Create webhook`}
        secretHelperText={t`Leave blank to generate a secret. It is shown only once after creation.`}
        onSubmit={handleCreate}
      />
      {createdSecret ? (
        <SecretDialog
          open
          secret={createdSecret}
          onClose={() => void finishCreate()}
        />
      ) : null}
    </>
  );
}
