"use client";

import { useLingui } from "@lingui/react/macro";

import {
  ArrowUpRight,
  Database,
  Download,
  Folder,
  Layers,
  Link2,
  MessageCircleQuestion,
  User,
  Users,
} from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";

import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import { metaString } from "@/features/analytics";
import type { AuditLogEntry } from "@/features/analytics/server";
import { DocumentTypeIcon } from "@/features/documents";
import { getDocumentTypeFromFilename } from "@/lib/utils/file/fileHelpers";
import { getDataroomDocDetailUrl } from "@/lib/utils/routes/dataroomRoutes";

import { isDataroomOnly, isFolderTarget, isSectionTarget } from "./Constants";

const LINK_HOVER_CLASS =
  "group hover:text-foreground flex min-w-0 items-center gap-2 underline-offset-3 transition-colors hover:underline hover:decoration-dotted";
const ARROW_ICON_CLASS =
  "text-muted-foreground h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5";

interface LinkWithHoverArrowProps {
  href: string;
  children: React.ReactNode;
}

function LinkWithHoverArrow({ href, children }: LinkWithHoverArrowProps) {
  return (
    <Link
      href={href}
      className={LINK_HOVER_CLASS}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
      <ArrowUpRight className={ARROW_ICON_CLASS} />
    </Link>
  );
}

function AuditTargetName({ name }: { name: string }) {
  return (
    <span className="text-muted-foreground min-w-0 text-sm">
      <ScrollText>{name}</ScrollText>
    </span>
  );
}

const EMPTY_CELL = <span className="text-muted-foreground text-sm">-</span>;

const ICON_LABEL_CLASS = "flex items-center gap-2";
const ICON_CLASS = "text-muted-foreground h-4 w-4 shrink-0";

export interface AuditLogTargetCellProps {
  log: AuditLogEntry;
  organizationSlug: string;
  dataroomId: string;
}

export function AuditLogTargetCell({
  log,
  organizationSlug,
  dataroomId,
}: AuditLogTargetCellProps) {
  return (
    <AuditTargetCellView
      targets={log.targets}
      action={log.action}
      metadata={log.metadata}
      organizationSlug={organizationSlug}
      dataroomId={dataroomId}
    />
  );
}

export interface AuditTargetCellViewProps {
  targets: AuditLogEntry["targets"];
  action: string;
  metadata: AuditLogEntry["metadata"];
  organizationSlug: string;
  dataroomId: string;
}

/** Shared target rendering for the All tab and the Viewers tab session rows. */
export function AuditTargetCellView({
  targets,
  action,
  metadata,
  organizationSlug,
  dataroomId,
}: AuditTargetCellViewProps) {
  const { t } = useLingui();

  if (isDataroomOnly(action)) {
    const dataroomTarget = targets?.find(
      (target) => target.type === "dataroom",
    );
    const dataroomName =
      metaString(dataroomTarget?.metadata, "name") ??
      metaString(metadata, "dataroomName") ??
      t`Dataroom`;
    return (
      <div className={ICON_LABEL_CLASS}>
        <Database className={ICON_CLASS} />
        <AuditTargetName name={dataroomName} />
      </div>
    );
  }

  if (!targets || targets.length === 0) {
    return EMPTY_CELL;
  }

  const relevantTargets = targets.filter((t) => t.type !== "dataroom");
  if (relevantTargets.length === 0) return EMPTY_CELL;

  const userTarget = relevantTargets.find((t) => t.type === "user");
  if (userTarget) {
    const name =
      metaString(userTarget.metadata, "name") ??
      metaString(userTarget.metadata, "email") ??
      t`Unknown`;
    return (
      <div className={ICON_LABEL_CLASS}>
        <User className={ICON_CLASS} />
        <AuditTargetName name={name} />
      </div>
    );
  }

  const documentTarget = relevantTargets.find((t) => t.type === "document");
  const folderTarget = relevantTargets.find(isFolderTarget);
  const sectionTarget = relevantTargets.find(isSectionTarget);
  const linkTarget = relevantTargets.find((t) => t.type === "link");
  const groupTarget = relevantTargets.find((t) => t.type === "group");
  const questionTarget = relevantTargets.find((t) => t.type === "question");
  const exportTarget = relevantTargets.find((t) => t.type === "bulkDownload");
  const target =
    documentTarget ??
    linkTarget ??
    groupTarget ??
    questionTarget ??
    sectionTarget ??
    folderTarget ??
    relevantTargets[0];
  if (!target) return EMPTY_CELL;

  const name = metaString(target.metadata, "name") ?? "";

  if (target.type === "link" && name) {
    return (
      <div className={ICON_LABEL_CLASS}>
        <Link2 className={ICON_CLASS} />
        <AuditTargetName name={name} />
      </div>
    );
  }

  if (target.type === "group" && name) {
    return (
      <div className={ICON_LABEL_CLASS}>
        <Users className={ICON_CLASS} />
        <AuditTargetName name={name} />
      </div>
    );
  }

  if (target.type === "dataroomSection" && name) {
    return (
      <div className={ICON_LABEL_CLASS}>
        <Layers className={ICON_CLASS} />
        <AuditTargetName name={name} />
      </div>
    );
  }

  if (target.type === "question" && name) {
    return (
      <div className={ICON_LABEL_CLASS}>
        <MessageCircleQuestion className={ICON_CLASS} />
        <AuditTargetName name={name} />
      </div>
    );
  }

  if (target.type === "document" && name && target.id) {
    const documentType = getDocumentTypeFromFilename(name);
    const contentType = metaString(target.metadata, "contentType");
    const documentUrl = getDataroomDocDetailUrl(
      organizationSlug,
      dataroomId,
      target.id,
    );
    return (
      <LinkWithHoverArrow href={documentUrl}>
        <DocumentTypeIcon
          value={contentType ?? documentType}
          className={ICON_CLASS}
          size={16}
        />
        <AuditTargetName name={name} />
      </LinkWithHoverArrow>
    );
  }

  if (target.type === "document" && name) {
    const documentType = getDocumentTypeFromFilename(name);
    const contentType = metaString(target.metadata, "contentType");
    return (
      <div className={ICON_LABEL_CLASS}>
        <DocumentTypeIcon
          value={contentType ?? documentType}
          className={ICON_CLASS}
          size={16}
        />
        <AuditTargetName name={name} />
      </div>
    );
  }

  if (exportTarget) {
    const exportName =
      metaString(exportTarget.metadata, "name") ??
      metaString(metadata, "jobId")?.slice(0, 8) ??
      t`Export`;
    return (
      <div className={ICON_LABEL_CLASS}>
        <Download className={ICON_CLASS} />
        <AuditTargetName name={exportName} />
      </div>
    );
  }

  if (isFolderTarget(target)) {
    return (
      <div className={ICON_LABEL_CLASS}>
        <Folder className={ICON_CLASS} />
        <AuditTargetName name={name} />
      </div>
    );
  }

  if (!name) return EMPTY_CELL;

  return (
    <div className={ICON_LABEL_CLASS}>
      <AuditTargetName name={name} />
    </div>
  );
}
