"use client";

import { Suspense, useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { notFound, useParams, useSearchParams } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { Archive, FileText, Mail } from "@hvelv/ui/components/icons";

import {
  PageLayout,
  ScaffoldContainer,
  ScaffoldSection,
  type NavEntry,
} from "@/components/layouts";
import { ViewerCell } from "@/features/analytics";
import { useOrg } from "@/features/organization";
import { ViewerVisitsTable } from "@/features/sharing/components/contacts/detail/ViewerVisitsTable";
import { useContactCache } from "@/features/sharing/hooks/invitations/useContactCache";
import { renameViewer } from "@/lib/actions/viewer";
import { invalidateOrgUrls } from "@/lib/query/invalidation";
import { withTabHref } from "@/lib/utils/routes/tabHref";

type ContactDetailTab = "content" | "link-invitations";

function resolveContactDetailTab(tab: string | null): ContactDetailTab {
  return tab === "link-invitations" ? "link-invitations" : "content";
}

const InviteTimeline = dynamic(
  () =>
    import("@/features/sharing/components/contacts/detail/InviteTimeline").then(
      (m) => ({
        default: m.InviteTimeline,
      }),
    ),
  { ssr: false },
);

const ArchiveDialog = dynamic(
  () =>
    import("@/features/sharing/components/contacts/ArchiveDialog").then(
      (m) => ({
        default: m.ArchiveDialog,
      }),
    ),
  {
    ssr: false,
  },
);

export function ContactDetailClient() {
  return (
    <Suspense
      fallback={
        <div className="text-muted-foreground p-6 text-sm">
          <Trans>Loading contacts…</Trans>
        </div>
      }
    >
      <ViewerDetailPageContent />
    </Suspense>
  );
}

function ViewerDetailPageContent() {
  const { t } = useLingui();
  const params = useParams();
  const searchParams = useSearchParams();
  const organizationSlug = String(params["slug"]);
  const rawViewerId = Array.isArray(params["viewerId"])
    ? params["viewerId"][0]
    : params["viewerId"];
  if (!rawViewerId) notFound();
  const viewerId = rawViewerId;

  const activeTab = resolveContactDetailTab(searchParams.get("tab"));
  const isContentTab = activeTab === "content";
  const isLinkInvitationsTab = activeTab === "link-invitations";

  const navigationItems = useMemo<NavEntry[]>(() => {
    const buildTabHref = (tab: ContactDetailTab) =>
      withTabHref(
        `/organization/${organizationSlug}/contacts/${viewerId}`,
        searchParams.toString(),
        tab,
      );

    return [
      {
        label: t`Content`,
        href: buildTabHref("content"),
        icon: <FileText className="h-4 w-4" />,
        active: isContentTab,
      },
      {
        label: t`Link invitations`,
        href: buildTabHref("link-invitations"),
        icon: <Mail className="h-4 w-4" />,
        active: isLinkInvitationsTab,
      },
    ];
  }, [
    organizationSlug,
    viewerId,
    searchParams,
    isContentTab,
    isLinkInvitationsTab,
    t,
  ]);

  const { organization, organizationId } = useOrg();

  const {
    viewer,
    isPending: viewerIsPending,
    error: viewerError,
    refetch,
  } = useContactCache({
    organizationSlug,
    organizationId,
    viewerId,
    enabled: (!!organizationSlug || !!organizationId) && !!viewerId,
  });

  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);

  const isArchived = viewer?.isArchived ?? false;

  const handleArchiveSuccess = () => {
    setArchiveDialogOpen(false);
    void invalidateOrgUrls(`/api/v1/viewers`, organizationSlug);
    void invalidateOrgUrls(`/api/v1/contacts/${viewerId}`, organizationSlug);
    void refetch();
  };

  const saveViewerName = useCallback(
    async (nextName: string) => {
      if (!viewer) return;
      const currentName =
        viewer.lastViewerName?.trim() || viewer.email.split("@")[0];
      if (nextName.trim() === currentName) return;

      setIsRenaming(true);
      try {
        if (!organization?.id) {
          toast.error(t`Organization not loaded`);
          return;
        }
        const result = await renameViewer({
          organizationId: organization.id,
          viewerId: viewer.id,
          name: nextName,
        });
        if (result.success) {
          await Promise.all([
            refetch(),
            invalidateOrgUrls(`/api/v1/viewers`, organizationSlug),
            invalidateOrgUrls(`/api/v1/contacts/${viewerId}`, organizationSlug),
          ]);
        } else {
          toast.error(result.error || t`Failed to rename contact`);
        }
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : t`Failed to rename contact`,
        );
      } finally {
        setIsRenaming(false);
      }
    },
    [viewer, viewerId, organization, refetch, organizationSlug, t],
  );

  return (
    <PageLayout
      title={
        viewer ? (
          <div className="flex items-center gap-3">
            <ViewerCell
              viewerName={viewer.lastViewerName}
              viewerEmail={viewer.email}
              isInternal={viewer.isInternal}
              isEmailVerified={viewer.verified}
              onRename={saveViewerName}
              renameDisabled={isRenaming}
              renameAriaLabel={t`Rename contact`}
            />
            {isArchived && (
              <Badge variant="secondary">
                <Trans>Archived</Trans>
              </Badge>
            )}
          </div>
        ) : (
          t`Contact`
        )
      }
      scaffoldSectionClassName="h-full w-full pt-2 pb-0"
      size="full"
      navigationItems={navigationItems}
      primaryActions={
        <Button
          variant={isArchived ? "outline" : "default"}
          onClick={() => setArchiveDialogOpen(true)}
          icon={<Archive className="h-4 w-4" />}
          text={isArchived ? t`Unarchive` : t`Archive`}
          disabled={!viewer}
        />
      }
    >
      <ScaffoldContainer size="full">
        <ScaffoldSection isFullWidth>
          {viewerError && !viewer ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <p className="text-muted-foreground text-sm">
                {t`Could not load contacts. Try again.`}
              </p>
              <Button
                variant="outline"
                text={t`Retry`}
                onClick={() => void refetch()}
              />
            </div>
          ) : isContentTab ? (
            <ViewerVisitsTable
              organizationSlug={organizationSlug}
              viewerId={viewerId}
              viewerEmail={viewer?.email}
              viewerName={viewer?.lastViewerName}
              visitCount={viewer?.totalViews}
              isLoading={viewerIsPending && !viewer}
            />
          ) : (
            <InviteTimeline
              organizationSlug={organizationSlug}
              organizationId={organization?.id ?? ""}
              viewerId={viewerId}
              viewerEmail={viewer?.email ?? ""}
            />
          )}
        </ScaffoldSection>
      </ScaffoldContainer>

      {archiveDialogOpen && (
        <ArchiveDialog
          isOpen={archiveDialogOpen}
          onClose={() => setArchiveDialogOpen(false)}
          viewer={viewer ?? undefined}
          viewerId={viewerId}
          organizationSlug={organizationSlug}
          organizationId={organization?.id ?? ""}
          isArchived={isArchived}
          onSuccess={handleArchiveSuccess}
        />
      )}
    </PageLayout>
  );
}
