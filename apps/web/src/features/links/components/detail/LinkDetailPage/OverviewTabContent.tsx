"use client";

import { useLingui } from "@lingui/react/macro";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import {
  StatMetricCard,
  StatMetricGrid,
} from "@/components/metrics/StatMetricCard";
import type { AdvancedGate } from "@/features/billing";
import type { LinkPage } from "@/features/content/server";
import { getOrgLinkDetailUrl } from "@/lib/utils/routes/orgLinkRoutes";

import { LinkContentSection } from "./LinkContentSection";
import { LinkSettingsForm } from "./LinkSettingsForm";

interface OverviewTabContentProps {
  organizationSlug: string;
  organizationId: string;
  link: LinkPage;
  refresh: () => Promise<void>;
  advGate: AdvancedGate;
}

export function OverviewTabContent({
  organizationSlug,
  organizationId,
  link,
  refresh,
  advGate,
}: OverviewTabContentProps) {
  const { t } = useLingui();
  const analyticsHref = getOrgLinkDetailUrl(organizationSlug, link.id, {
    tab: "analytics",
  });
  const invitationsHref = getOrgLinkDetailUrl(organizationSlug, link.id, {
    tab: "invitations",
  });

  const isExpired = link.expiresAt
    ? new Date(link.expiresAt) < new Date()
    : false;

  return (
    <div className="space-y-6">
      <StatMetricGrid>
        <StatMetricCard
          kind="views"
          label={t`Views`}
          value={link._count.views}
          href={analyticsHref}
        />
        <StatMetricCard
          kind="invitations"
          label={t`Invitations`}
          value={link._count.invitationCampaigns}
          href={invitationsHref}
        />
        <StatMetricCard
          kind="created"
          label={t`Created`}
          value={
            <FormattedDateTime
              date={link.createdAt}
              showTimeZoneAbbreviation={false}
            />
          }
        />
        <StatMetricCard
          kind="expires"
          label={t`Expires`}
          value={
            link.expiresAt ? (
              <FormattedDateTime
                date={link.expiresAt}
                showTimeZoneAbbreviation={false}
              />
            ) : (
              t`Never`
            )
          }
          muted={isExpired}
        />
      </StatMetricGrid>
      <LinkContentSection
        link={link}
        organizationSlug={organizationSlug}
        organizationId={organizationId}
        refresh={refresh}
        advGate={advGate}
      />
      <LinkSettingsForm
        link={link}
        organizationSlug={organizationSlug}
        refresh={refresh}
      />
    </div>
  );
}
