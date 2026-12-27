"use client";

import { useLingui } from "@lingui/react/macro";

import {
  DeleteDangerZone,
  OrganizationIconField,
  SettingsField,
  SocialLinksField,
} from "@/components/common/settings";
import { SelectField } from "@/components/common/settings/SelectField";
import { PageLayout, ScaffoldContainer } from "@/components/layouts";
import { useOrg } from "@/features/organization";
import { useDeleteOrg } from "@/hooks/deletion/useDeleteActions";
import { updateOrg } from "@/lib/actions/org";
import { TZ_OPTIONS } from "@/lib/constants/tzOptions";
import { URL } from "@/lib/i18n/globalTerms";
import { invalidateOrgProfileQueries } from "@/lib/query/invalidation";
import { regionLabel } from "@/lib/utils/regionMapping";

export function SettingsGeneralClient() {
  const { t } = useLingui();
  const pageTitle = t`General`;
  const pageSubtitle = t`Manage your organization's general settings`;

  const { organization, isPending, refetch } = useOrg();
  const deleteOrg = useDeleteOrg(organization?.id ?? "");

  // refetch() only refreshes the single-org query; the orgs list (switcher,
  // chrome cache) carries name/logo too and must be invalidated whole.
  const refreshAfterUpdate = async () => {
    await refetch();
    await invalidateOrgProfileQueries(organization?.slug);
  };

  const isLoading = isPending && !organization;

  if (!organization && !isPending) {
    return (
      <PageLayout
        title={pageTitle}
        subtitle={pageSubtitle}
        scaffoldSectionClassName="w-full pt-2 pb-6"
        size="small"
      >
        <ScaffoldContainer size="small">
          <p className="text-muted-foreground text-sm">
            {t`Organization not found.`}
          </p>
        </ScaffoldContainer>
      </PageLayout>
    );
  }

  const handleUpdateName = async (data: { value: string | boolean }) => {
    if (!organization) return { success: false };
    const result = await updateOrg({
      organizationId: organization.id,
      name: data.value as string,
    });

    if (result.success) {
      await refreshAfterUpdate();
    }

    return result;
  };

  const handleUpdateDescription = async (data: { value: string | boolean }) => {
    if (!organization) return { success: false };
    const result = await updateOrg({
      organizationId: organization.id,
      description: (data.value as string) || "",
    });

    if (result.success) {
      await refreshAfterUpdate();
    }

    return result;
  };

  const handleUpdateBrandUrl = async (data: { value: string | boolean }) => {
    if (!organization) return { success: false };
    const result = await updateOrg({
      organizationId: organization.id,
      brandUrl: (data.value as string) || "",
    });

    if (result.success) {
      await refreshAfterUpdate();
    }

    return result;
  };

  const handleUpdateSocialLinks = async (
    socialLinks: Record<string, string>,
  ) => {
    if (!organization) return { success: false };
    const result = await updateOrg({
      organizationId: organization.id,
      socialLinks,
    });

    if (result.success) {
      await refreshAfterUpdate();
    }

    return result;
  };

  const isOwnerRole = organization?.userRole === "owner";

  return (
    <PageLayout
      title={pageTitle}
      subtitle={pageSubtitle}
      scaffoldSectionClassName="w-full pt-2 pb-6"
      size="small"
    >
      <ScaffoldContainer size="small">
        <div className="space-y-6">
          <OrganizationIconField
            key={organization?.id ?? "loading"}
            organizationId={organization?.id ?? ""}
            organizationSlug={organization?.slug ?? ""}
            organizationName={organization?.name ?? ""}
            defaultLogo={organization?.logo}
            isLoading={isLoading}
          />

          <SettingsField
            title={t`Organization Name`}
            description={t`The name of your organization. This will be visible to all members.`}
            onSubmit={handleUpdateName}
            defaultValue={organization?.name ?? ""}
            type="text"
            placeholder={t`e.g., Acme Inc., My Company`}
            maxLength={255}
            helpText={t`Max 255 characters.`}
            isLoading={isLoading}
          />

          <SettingsField
            title={t`Organization Slug`}
            description={t`The unique ${URL} identifier for your organization. This cannot be changed.`}
            onSubmit={async () => ({
              success: false,
              error: t`Slug cannot be changed`,
            })}
            defaultValue={organization?.slug ?? ""}
            type="text"
            disabled={true}
            helpText={t`This field is read-only.`}
            isLoading={isLoading}
          />

          <SettingsField
            title={t`Description`}
            description={t`Short description of your organization. Shown to viewers on brand card.`}
            onSubmit={handleUpdateDescription}
            defaultValue={organization?.description ?? ""}
            type="textarea"
            placeholder={t`e.g., We help teams share documents securely.`}
            maxLength={280}
            helpText={t`Max 280 characters.`}
            required={false}
            isLoading={isLoading}
          />

          <SelectField
            title={t`Reporting time zone`}
            description={t`Default IANA zone for shared analytics and reports. Members can override personally.`}
            defaultValue={organization?.timezone ?? null}
            options={TZ_OPTIONS.map((tzOption) => ({
              label: tzOption.label,
              value: tzOption.value,
            }))}
            placeholder={t`Select time zone`}
            helpText={t`Used when a dashboard does not pass a personal timezone.`}
            onSubmit={async (value) => {
              if (!organization) return { success: false };
              const result = await updateOrg({
                organizationId: organization.id,
                timezone: value,
              });
              if (result.success) await refreshAfterUpdate();
              return result;
            }}
            isLoading={isLoading}
          />

          <SettingsField
            title={t`Brand ${URL}`}
            description={t`Link when viewers click your logo. Leave empty and the logo will not redirect anywhere.`}
            onSubmit={handleUpdateBrandUrl}
            defaultValue={organization?.brandUrl ?? ""}
            type="text"
            placeholder="https://yourcompany.com"
            required={false}
            isLoading={isLoading}
          />

          <SocialLinksField
            defaultValue={organization?.socialLinks ?? undefined}
            onSubmit={handleUpdateSocialLinks}
            isLoading={isLoading}
          />

          <SelectField
            title={t`Require two-factor authentication`}
            description={t`Members without two-factor authentication enabled cannot use this organization until they enroll. API keys are not affected.`}
            defaultValue={(() => {
              try {
                const meta: unknown = organization?.metadata
                  ? JSON.parse(organization.metadata)
                  : null;
                return meta &&
                  typeof meta === "object" &&
                  (meta as Record<string, unknown>)["twoFactorRequired"] ===
                    true
                  ? "true"
                  : "false";
              } catch {
                return "false";
              }
            })()}
            options={[
              { label: t`Required`, value: "true" },
              { label: t`Optional`, value: "false" },
            ]}
            helpText={t`Applies to human dashboard sessions only.`}
            onSubmit={async (value) => {
              if (!organization) return { success: false };
              const result = await updateOrg({
                organizationId: organization.id,
                twoFactorRequired: value === "true",
              });
              if (result.success) await refreshAfterUpdate();
              return result;
            }}
            isLoading={isLoading}
          />

          <SettingsField
            title={t`Region`}
            description={t`The storage region for your organization. This cannot be changed.`}
            onSubmit={async () => ({
              success: false,
              error: t`Region cannot be changed`,
            })}
            defaultValue={regionLabel(organization?.region, t`Not set`)}
            type="text"
            disabled={true}
            helpText={t`This field is read-only.`}
            isLoading={isLoading}
          />

          {isLoading || isOwnerRole ? (
            <DeleteDangerZone
              target="organization"
              organizationId={organization?.id}
              title={t`Danger Zone`}
              description={t`Permanently delete this organization and all of its data. Members lose access immediately. Datarooms, documents, and custom domains are removed. This cannot be undone.`}
              actionLabel={t`Delete Organization`}
              onAction={deleteOrg}
              confirmText={t`This cannot be undone.`}
              isLoading={isLoading}
            />
          ) : null}
        </div>
      </ScaffoldContainer>
    </PageLayout>
  );
}
