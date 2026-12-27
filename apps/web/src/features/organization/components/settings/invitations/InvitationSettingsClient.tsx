/* @license Enterprise */

"use client";

import { useCallback, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { PageLayout, ScaffoldContainer } from "@/components/layouts";
import { useAdvancedGate } from "@/features/billing";
import { useOrg } from "@/features/organization";
import { CreateTemplateButton } from "@/features/organization/components/settings/invitations/CreateTemplateButton";
import { InvitationDefaultsForm } from "@/features/organization/components/settings/invitations/InvitationDefaultsForm";
import { TemplatesSection } from "@/features/organization/components/settings/invitations/TemplatesSection";
import {
  inviteTemplatesPath,
  useInviteSettings,
  useInviteTemplates,
} from "@/features/sharing";
import { invalidateOrgUrls } from "@/lib/query/invalidation";

export function InvitationSettingsClient() {
  const { t } = useLingui();
  const [createTemplateOpen, setCreateTemplateOpen] = useState(false);
  const [editTemplateOpen, setEditTemplateOpen] = useState(false);

  const {
    slug: organizationSlug,
    organization,
    isPending: orgIsPending,
  } = useOrg();
  const inviteGate = useAdvancedGate(organizationSlug, "emailInvites");

  const {
    settings,
    isPending: settingsIsPending,
    refetch: refetchSettings,
  } = useInviteSettings({
    organizationSlug,
    organizationId: organization?.id,
    enabled: !!organizationSlug,
  });

  const {
    templates,
    isPending: templatesIsPending,
    isFetching: templatesIsFetching,
    error: templatesError,
    refetch: refetchTemplates,
  } = useInviteTemplates({
    organizationSlug,
    organizationId: organization?.id,
    enabled: !!organizationSlug,
  });

  const refreshTemplates = useCallback(() => {
    void refetchTemplates();
    void invalidateOrgUrls(
      inviteTemplatesPath(organizationSlug),
      organizationSlug,
    );
  }, [refetchTemplates, organizationSlug]);

  const refreshSettings = useCallback(() => {
    void refetchSettings();
    void invalidateOrgUrls(
      `/api/v1/link-invitation-settings`,
      organizationSlug,
    );
  }, [refetchSettings, organizationSlug]);

  const openCreate = useCallback(() => {
    inviteGate.guard(() => setCreateTemplateOpen(true));
  }, [inviteGate]);

  const loading = orgIsPending || settingsIsPending || templatesIsPending;
  const organizationId = organization?.id ?? "";

  return (
    <PageLayout
      title={t`Email invitations`}
      subtitle={t`Defaults and reusable message templates for sending links via email`}
      scaffoldSectionClassName="w-full pt-2 pb-6"
      size="small"
      primaryActions={
        <CreateTemplateButton
          organizationId={organizationId}
          organizationName={organization?.name}
          open={createTemplateOpen}
          onOpenChange={setCreateTemplateOpen}
          onSaved={refreshTemplates}
          shortcutEnabled={!editTemplateOpen}
          locked={inviteGate.locked}
          onCreateClick={openCreate}
          dataReady={inviteGate.dataReady}
        />
      }
    >
      <ScaffoldContainer size="small">
        <div className="space-y-6 pb-8">
          <fieldset
            disabled={loading}
            aria-busy={loading}
            className="m-0 min-w-0 space-y-6 border-0 p-0"
          >
            <InvitationDefaultsForm
              organizationId={organizationId}
              settings={settings}
              loading={loading}
              onSaved={refreshSettings}
              locked={inviteGate.locked}
              guard={inviteGate.guard}
            />

            <TemplatesSection
              organizationId={organizationId}
              organizationSlug={organizationSlug}
              organizationName={organization?.name}
              templates={templates}
              loading={loading}
              isFetching={templatesIsFetching}
              error={templatesError}
              onRetry={refreshTemplates}
              onCreateClick={openCreate}
              locked={inviteGate.locked}
              guard={inviteGate.guard}
              onEditDialogOpenChange={setEditTemplateOpen}
              onMutate={refreshTemplates}
            />
          </fieldset>

          <p className="text-muted-foreground text-xs">
            <Trans>
              When you send from a link, recipients are added manually, from
              contacts, by tag, or from the link allow list. Templates and
              defaults pre-fill the send dialog - each send can still be
              customized before delivery.
            </Trans>
          </p>
        </div>
      </ScaffoldContainer>
      {inviteGate.LimitDialog}
    </PageLayout>
  );
}
