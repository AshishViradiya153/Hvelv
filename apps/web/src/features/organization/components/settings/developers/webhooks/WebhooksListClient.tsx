/* @license Enterprise */

"use client";

import { useCallback, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@hvelv/ui/components/empty";
import { Plus, Webhook } from "@hvelv/ui/components/icons";

import { ScaffoldContainer } from "@/components/layouts";
import { useAdvancedGate } from "@/features/billing";
import { useOrg } from "@/features/organization";
import { DevLayout } from "@/features/organization/components/settings/developers/DevLayout";
import { DeadLetters } from "@/features/organization/components/settings/developers/webhooks/DeadLetters";
import { SetupGuide } from "@/features/organization/components/settings/developers/webhooks/SetupGuide/index";
import { WebhooksList } from "@/features/organization/components/settings/developers/webhooks/WebhooksList";
import useWebhooks from "@/features/organization/hooks/webhooks/useWebhooks";
import { devWhNewUrl } from "@/lib/utils/routes/settingsRoutes";

export function WebhooksListClient() {
  const { t } = useLingui();
  const params = useParams();
  const router = useRouter();
  const organizationSlug =
    typeof params["slug"] === "string" ? params["slug"] : "";
  const { organization } = useOrg();
  const organizationId = organization?.id;

  const { webhooks, isPending, error } = useWebhooks({
    organizationSlug,
    organizationId,
  });
  const gate = useAdvancedGate(organizationSlug, "webhooks");
  const [guideOpen, setGuideOpen] = useState(false);

  const openCreate = useCallback(() => {
    router.push(devWhNewUrl(organizationSlug));
  }, [organizationSlug, router]);

  return (
    <DevLayout
      slug={organizationSlug}
      tab="webhooks"
      primaryActions={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setGuideOpen(true)}
            text={t`Setup guide`}
          />
          <Button
            type="button"
            onClick={() => gate.guard(openCreate)}
            icon={<Plus className="h-4 w-4" />}
            text={t`Create webhook`}
          />
        </div>
      }
    >
      <ScaffoldContainer size="small">
        <SetupGuide open={guideOpen} onOpenChange={setGuideOpen} />
        {error ? (
          <div className="border-border bg-muted/50 rounded-md border px-4 py-6 text-center text-sm">
            <p className="text-foreground font-medium">
              <Trans>Couldn&apos;t load webhooks.</Trans>
            </p>
            <p className="text-muted-foreground mt-1">
              <Trans>
                You need permission to manage webhooks. Contact an administrator
                if you expected this to work.
              </Trans>
            </p>
          </div>
        ) : webhooks.length === 0 && !isPending ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Webhook className="h-12 w-12" />
              </EmptyMedia>
              <EmptyTitle>{t`No webhooks yet`}</EmptyTitle>
              <EmptyDescription>
                {t`Create an endpoint to receive notifications when events happen in your organization, like link updates, document activity, and file uploads.`}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                type="button"
                onClick={() => gate.guard(openCreate)}
                icon={<Plus className="h-4 w-4" />}
                text={t`Create webhook`}
              />
            </EmptyContent>
          </Empty>
        ) : (
          <WebhooksList
            webhooks={webhooks}
            organizationSlug={organizationSlug}
            isLoading={isPending && webhooks.length === 0}
          />
        )}
        <DeadLetters />
      </ScaffoldContainer>
      {gate.LimitDialog}
    </DevLayout>
  );
}
