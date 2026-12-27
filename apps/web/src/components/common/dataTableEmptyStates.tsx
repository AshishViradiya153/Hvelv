"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Archive,
  ArchiveRestore,
  Database,
  Eye,
  FileStack,
  FileText,
  Globe,
  KeyRound,
  Link2,
  Mail,
  MessageSquare,
  Shield,
  Stamp,
  Tag,
  Users,
} from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";

import { TableEmptyState } from "@/components/common/tableEmptyState";
import { DOMAIN, DOMAINS, WATERMARK } from "@/lib/i18n/globalTerms";

export function LinksTableEmptyState({
  isArchivedView,
  hasActiveFilters,
  isDataroomLinks,
  groupId,
  onBackToActive,
  emptyReason,
}: {
  isArchivedView: boolean;
  hasActiveFilters: boolean;
  isDataroomLinks?: boolean | undefined;
  groupId?: string | undefined;
  onBackToActive?: (() => void) | undefined;
  emptyReason?: "no_visible_rooms" | undefined;
}) {
  const { t } = useLingui();
  const createLinkShortcut = groupId ? "G" : "C";

  if (emptyReason === "no_visible_rooms") {
    return (
      <TableEmptyState
        icon={Shield}
        title={<Trans>No access</Trans>}
        description={
          <Trans>
            You don&apos;t have access to the rooms this list is scoped to, so
            its links can&apos;t be shown.
          </Trans>
        }
      />
    );
  }

  const description = hasActiveFilters ? (
    <Trans>No links match your filters.</Trans>
  ) : isArchivedView ? (
    <Trans>Archived links will appear here.</Trans>
  ) : isDataroomLinks ? (
    <Trans>
      Press{" "}
      <KbdGroup>
        <Kbd>{createLinkShortcut}</Kbd>
      </KbdGroup>{" "}
      to create a link and share this dataroom with viewers.
    </Trans>
  ) : (
    <Trans>
      Press{" "}
      <KbdGroup>
        <Kbd>{createLinkShortcut}</Kbd>
      </KbdGroup>{" "}
      to create a link and share this document with viewers.
    </Trans>
  );

  return (
    <TableEmptyState
      icon={isArchivedView ? Archive : Link2}
      title={
        isArchivedView ? (
          <Trans>No archived links</Trans>
        ) : (
          <Trans>No links yet</Trans>
        )
      }
      description={description}
      actions={
        isArchivedView && onBackToActive ? (
          <Button
            variant="outline"
            size="sm"
            text={t`Back to active links`}
            icon={<ArchiveRestore className="h-4 w-4" />}
            onClick={onBackToActive}
          />
        ) : undefined
      }
    />
  );
}

export function VisitsTableEmptyState({
  hasActiveFilters,
  isDataroom,
  isContactDetail,
}: {
  hasActiveFilters?: boolean | undefined;
  isDataroom?: boolean | undefined;
  isContactDetail?: boolean | undefined;
}) {
  return (
    <TableEmptyState
      icon={Eye}
      title={<Trans>No visits yet</Trans>}
      description={
        hasActiveFilters ? (
          <Trans>No visits match your filters.</Trans>
        ) : isContactDetail ? (
          <Trans>This contact hasn&apos;t viewed any content yet.</Trans>
        ) : isDataroom ? (
          <Trans>
            Visit data will appear here once viewers start accessing your
            dataroom.
          </Trans>
        ) : (
          <Trans>
            Visit data will appear here once viewers start accessing your
            content.
          </Trans>
        )
      }
    />
  );
}

/** Client-filter empty; page gate owns total===0. */
export function ViewersTableEmptyState() {
  return (
    <TableEmptyState
      icon={Users}
      title={<Trans>No contacts match your filters</Trans>}
      description={<Trans>Try adjusting your search or filters.</Trans>}
    />
  );
}

export function AuditLogsEmpty() {
  return (
    <TableEmptyState
      icon={FileText}
      title={<Trans>No audit logs yet</Trans>}
      description={
        <Trans>
          Audit logs will appear here once activity occurs in your dataroom.
        </Trans>
      }
    />
  );
}

export function AuditViewersEmptyState() {
  return (
    <TableEmptyState
      icon={Eye}
      title={<Trans>No viewers yet</Trans>}
      description={
        <Trans>
          Viewer information will appear here once someone accesses your
          dataroom.
        </Trans>
      }
    />
  );
}

export function QATableEmptyState() {
  return (
    <TableEmptyState
      icon={MessageSquare}
      title={<Trans>No questions yet</Trans>}
      description={
        <Trans>
          Press{" "}
          <KbdGroup>
            <Kbd>N</Kbd>
          </KbdGroup>{" "}
          to add a question, or wait for viewers to ask in the Q&amp;A section.
        </Trans>
      }
    />
  );
}

/** Client-filter empty; page gate owns total===0. */
export function AgreementsEmpty() {
  return (
    <TableEmptyState
      icon={Stamp}
      title={<Trans>No agreements match your filters</Trans>}
      description={<Trans>Try adjusting your search or filters.</Trans>}
    />
  );
}

export function AgreementAcceptanceEmpty() {
  return (
    <TableEmptyState
      icon={Stamp}
      title={<Trans>No agreement activity yet</Trans>}
      description={
        <Trans>
          Agreement acceptances appear here when a viewer accepts an agreement.
        </Trans>
      }
    />
  );
}

export function VersionsTableEmptyState({
  hasActiveFilters,
}: {
  hasActiveFilters?: boolean | undefined;
}) {
  return (
    <TableEmptyState
      icon={FileStack}
      title={<Trans>No versions available yet.</Trans>}
      description={
        hasActiveFilters ? (
          <Trans>No versions match your filters.</Trans>
        ) : (
          <Trans>
            Use Add Version in the toolbar to upload a new version of this
            document.
          </Trans>
        )
      }
    />
  );
}

export function TagsTableEmptyState({
  hasActiveFilters,
}: {
  hasActiveFilters?: boolean | undefined;
}) {
  return (
    <TableEmptyState
      icon={Tag}
      title={<Trans>No tags yet</Trans>}
      description={
        hasActiveFilters ? (
          <Trans>No tags match your filters.</Trans>
        ) : (
          <Trans>
            Press{" "}
            <KbdGroup>
              <Kbd>T</Kbd>
            </KbdGroup>{" "}
            to create a tag for your links.
          </Trans>
        )
      }
    />
  );
}

export function MembersTableEmptyState({
  hasActiveFilters,
}: {
  hasActiveFilters?: boolean | undefined;
}) {
  return (
    <TableEmptyState
      icon={Users}
      title={<Trans>No members yet</Trans>}
      description={
        hasActiveFilters ? (
          <Trans>No members match your filters.</Trans>
        ) : (
          <Trans>
            Press{" "}
            <KbdGroup>
              <Kbd>M</Kbd>
            </KbdGroup>{" "}
            to invite team members to your organization.
          </Trans>
        )
      }
    />
  );
}

export function InvitationsEmpty({
  isIncoming,
  hasActiveFilters,
}: {
  isIncoming: boolean;
  hasActiveFilters?: boolean | undefined;
}) {
  return (
    <TableEmptyState
      icon={Mail}
      title={
        isIncoming ? (
          <Trans>No incoming invitations</Trans>
        ) : (
          <Trans>No pending invitations</Trans>
        )
      }
      description={
        hasActiveFilters ? (
          <Trans>No invitations match your filters.</Trans>
        ) : isIncoming ? (
          <Trans>Invitations from other organizations will appear here.</Trans>
        ) : (
          <Trans>
            Invitations you send will appear here until they are accepted or
            expire.
          </Trans>
        )
      }
    />
  );
}

export function LinkInvitesEmpty({
  hasActiveFilters,
  actions,
}: {
  hasActiveFilters?: boolean | undefined;
  actions?: React.ReactNode | undefined;
}) {
  return (
    <TableEmptyState
      icon={Mail}
      title={
        hasActiveFilters ? (
          <Trans>No invitations match your filters</Trans>
        ) : (
          <Trans>No email invitations yet</Trans>
        )
      }
      description={
        hasActiveFilters ? (
          <Trans>Try adjusting your search or filters.</Trans>
        ) : (
          <Trans>
            Send this link via email to track recipients, resends, and views
            here.
          </Trans>
        )
      }
      actions={!hasActiveFilters ? actions : undefined}
    />
  );
}

export function ViewerInvitesEmpty({
  hasActiveFilters,
}: {
  hasActiveFilters?: boolean | undefined;
}) {
  return (
    <TableEmptyState
      icon={Mail}
      title={
        hasActiveFilters ? (
          <Trans>No invitations match your filters</Trans>
        ) : (
          <Trans>No link invitations sent to this contact yet</Trans>
        )
      }
      description={
        hasActiveFilters ? (
          <Trans>Try adjusting your search or filters.</Trans>
        ) : (
          <Trans>
            Invite this contact from a document or data room link to see
            invitation history here.
          </Trans>
        )
      }
    />
  );
}

export function LinkPresetsEmpty({
  hasActiveFilters,
}: {
  hasActiveFilters?: boolean | undefined;
}) {
  return (
    <TableEmptyState
      icon={Link2}
      title={<Trans>No link presets yet</Trans>}
      description={
        hasActiveFilters ? (
          <Trans>No link presets match your filters.</Trans>
        ) : (
          <Trans>
            Press{" "}
            <KbdGroup>
              <Kbd>P</Kbd>
            </KbdGroup>{" "}
            to create a link preset with reusable link settings.
          </Trans>
        )
      }
    />
  );
}

export function WatermarkConfigsEmpty({
  hasActiveFilters,
}: {
  hasActiveFilters?: boolean | undefined;
}) {
  return (
    <TableEmptyState
      icon={Stamp}
      title={<Trans>No {WATERMARK} configurations yet</Trans>}
      description={
        hasActiveFilters ? (
          <Trans>No {WATERMARK} configurations match your filters.</Trans>
        ) : (
          <Trans>
            Press{" "}
            <KbdGroup>
              <Kbd>S</Kbd>
            </KbdGroup>{" "}
            to create your first {WATERMARK} configuration.
          </Trans>
        )
      }
    />
  );
}

export function DomainsTableEmptyState({
  isArchived,
  hasActiveFilters,
}: {
  isArchived: boolean;
  hasActiveFilters?: boolean | undefined;
}) {
  return (
    <TableEmptyState
      icon={Globe}
      title={
        isArchived ? (
          <Trans>No archived {DOMAINS}</Trans>
        ) : (
          <Trans>No {DOMAINS} yet</Trans>
        )
      }
      description={
        hasActiveFilters ? (
          <Trans>No {DOMAINS} match your filters.</Trans>
        ) : isArchived ? (
          <Trans>Archived {DOMAINS} will appear here.</Trans>
        ) : (
          <Trans>
            Press{" "}
            <KbdGroup>
              <Kbd>D</Kbd>
            </KbdGroup>{" "}
            to add a custom {DOMAIN} for your links and data rooms.
          </Trans>
        )
      }
    />
  );
}

export function ApiKeysTableEmptyState({
  hasActiveFilters,
  actions,
}: {
  hasActiveFilters?: boolean | undefined;
  actions?: React.ReactNode | undefined;
}) {
  return (
    <TableEmptyState
      icon={KeyRound}
      title={<Trans>No API keys yet</Trans>}
      description={
        hasActiveFilters ? (
          <Trans>No API keys match your filters.</Trans>
        ) : (
          <Trans>Create a key to automate links over the REST API.</Trans>
        )
      }
      actions={!hasActiveFilters ? actions : undefined}
    />
  );
}

export function AccessTableEmptyState({
  hasActiveFilters,
}: {
  hasActiveFilters?: boolean | undefined;
}) {
  return (
    <TableEmptyState
      icon={Shield}
      title={<Trans>No access</Trans>}
      description={
        hasActiveFilters ? (
          <Trans>No members match your filters.</Trans>
        ) : (
          <Trans>Members with access to this dataroom will appear here.</Trans>
        )
      }
    />
  );
}

export function MostVisitedDocsEmpty({
  hasActiveFilters,
}: {
  hasActiveFilters?: boolean | undefined;
}) {
  return (
    <TableEmptyState
      icon={FileText}
      title={<Trans>No documents viewed yet</Trans>}
      description={
        hasActiveFilters ? (
          <Trans>No documents match your filters.</Trans>
        ) : (
          <Trans>
            Document views will appear here once viewers start accessing your
            dataroom.
          </Trans>
        )
      }
    />
  );
}

export function PermsNotInRoom({
  actions,
}: {
  actions?: React.ReactNode | undefined;
}) {
  return (
    <TableEmptyState
      icon={Shield}
      title={<Trans>Not in a dataroom</Trans>}
      description={
        <Trans>
          Add this document to a dataroom to manage view and download
          permissions across links and groups.
        </Trans>
      }
      actions={actions}
    />
  );
}

export function PermsPickRoom() {
  return (
    <TableEmptyState
      icon={Database}
      title={<Trans>Select a dataroom</Trans>}
      description={
        <Trans>
          This document is in multiple datarooms. Choose one on the right to
          manage permissions for links and groups in that dataroom.
        </Trans>
      }
    />
  );
}

export function PermsLinksEmpty() {
  return (
    <TableEmptyState
      icon={Link2}
      title={<Trans>No dataroom links</Trans>}
      description={
        <Trans>
          This dataroom has no active links yet. Create a link to share content
          and set view or download access for this document.
        </Trans>
      }
    />
  );
}

export function PermsGroupsEmpty() {
  return (
    <TableEmptyState
      icon={Users}
      title={<Trans>No viewer groups</Trans>}
      description={
        <Trans>
          This dataroom has no viewer groups yet. Group defaults apply when a
          group link has no per-link permission for this document.
        </Trans>
      }
    />
  );
}
