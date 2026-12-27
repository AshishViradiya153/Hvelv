import type { ComponentType, ReactNode } from "react";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  displayRoomSessionAction,
  downloadDocumentIds,
  isDataroomAuditAction,
  isRoomViewedAction,
  metaBoolean,
  metaNumber,
  metaString,
  viewedDeviceFromLog,
  VIEWER_AUDIT_SOURCE,
  type DataroomAuditAction,
} from "@/features/analytics";
import type { AuditLogEntry } from "@/features/analytics/server";
import { isJsonObject } from "@/lib/types/jsonValue";

import { ACTION_ICONS } from "./ActionIcons";
import { ACTION_LABELS } from "./ActionLabels";

const Bold = ({ children }: { children: ReactNode }) => (
  <span className="text-foreground font-semibold">{children}</span>
);

const DATAROOM_ONLY = [
  "DATAROOM_INDEX_DOWNLOADED",
  "DATAROOM_CREATED",
  "DATAROOM_CREATED_FROM_TEMPLATE",
  "DATAROOM_UPDATED",
  "DATAROOM_RENAMED",
  "DATAROOM_ARCHIVED",
  "DATAROOM_UNARCHIVED",
  "DATAROOM_DELETED",
] as const satisfies readonly DataroomAuditAction[];

const EXPANDABLE_DOWNLOADS = [
  "DOWNLOAD_REQUESTED",
  "DOWNLOAD_READY",
  "DOWNLOAD_DOWNLOADED",
  "DOWNLOAD_REVOKED",
  "DOWNLOAD_EXPIRED",
  "DOWNLOAD_FAILED",
  "DOWNLOAD_CANCELLED",
] as const satisfies readonly DataroomAuditAction[];

export type DataroomOnly = (typeof DATAROOM_ONLY)[number];
export type ExpandableDownload = (typeof EXPANDABLE_DOWNLOADS)[number];

const DATAROOM_ONLY_SET = new Set<string>(DATAROOM_ONLY);
const EXPANDABLE_DOWNLOADS_SET = new Set<string>(EXPANDABLE_DOWNLOADS);

export function isDataroomOnly(action: string): action is DataroomOnly {
  return DATAROOM_ONLY_SET.has(action);
}

export function isExpandableDownload(
  action: string,
): action is ExpandableDownload {
  return EXPANDABLE_DOWNLOADS_SET.has(action);
}

export function isFolderTarget(t: { type: string }): boolean {
  return t.type === "dataroomFolder";
}

export function isSectionTarget(t: { type: string }): boolean {
  return t.type === "dataroomSection";
}

export function canExpand(log: AuditLogEntry, translate: MsgTr): boolean {
  if (viewedDeviceFromLog(log, translate) != null) return true;

  if (!isExpandableDownload(log.action)) return false;

  return (downloadDocumentIds(log.metadata)?.length ?? 0) > 0;
}

export type ActionUi = {
  label: string;
  icon: ComponentType<{ className?: string | undefined }>;
};

export function actionConfig(
  action: string,
  translate: MsgTr,
  metadata?: AuditLogEntry["metadata"],
): ActionUi | undefined {
  if (!isDataroomAuditAction(action)) return undefined;
  const displayed = displayRoomSessionAction(
    action,
    metaString(metadata, "source"),
  );
  if (!isDataroomAuditAction(displayed)) return undefined;
  if (
    displayed === "DATAROOM_QUESTION_ANSWERED" &&
    metaString(metadata, "answerStatus") === "DRAFT"
  ) {
    return {
      label: translate(msg`Draft answer saved`),
      icon: ACTION_ICONS[displayed],
    };
  }
  return {
    label: translate(ACTION_LABELS[displayed]),
    icon: ACTION_ICONS[displayed],
  };
}

function docTarget(
  targets: AuditLogEntry["targets"],
): { name: string | null } | null {
  const doc = targets?.find((t) => t.type === "document");
  if (!doc) return null;
  const name = metaString(doc.metadata, "name") || null;
  return { name };
}

function folderTarget(
  targets: AuditLogEntry["targets"],
): { name: string | null } | null {
  const folder = targets?.find(isFolderTarget);
  if (!folder) return null;
  const name = metaString(folder.metadata, "name") || null;
  return { name };
}

function questionTarget(
  targets: AuditLogEntry["targets"],
): { name: string | null } | null {
  const question = targets?.find((t) => t.type === "question");
  if (!question) return null;
  const name = metaString(question.metadata, "name") || null;
  return { name };
}

function boardItemTarget(
  targets: AuditLogEntry["targets"],
): { title: string | null; linkName: string | null } | null {
  const item = targets?.find((t) => t.type === "boardItem");
  if (!item) return null;
  return {
    title: metaString(item.metadata, "title") || null,
    linkName: metaString(item.metadata, "linkName") || null,
  };
}

function folderPlacement(
  folderName: string | null | undefined,
  translate: MsgTr,
): ReactNode {
  const rootLabel = translate(msg`root`);
  return folderName ? (
    <Trans>
      in <Bold>{folderName}</Bold>
    </Trans>
  ) : (
    <Trans>
      at <Bold>{rootLabel}</Bold>
    </Trans>
  );
}

function folderMove(
  from: string | null | undefined,
  to: string | null | undefined,
  translate: MsgTr,
): ReactNode {
  const rootLabel = translate(msg`root`);
  const fromLabel = from ?? rootLabel;
  const toLabel = to ?? rootLabel;
  return (
    <Trans>
      from <Bold>{fromLabel}</Bold> to <Bold>{toLabel}</Bold>
    </Trans>
  );
}

export function actionContext(
  action: string,
  targets: AuditLogEntry["targets"],
  metadata: AuditLogEntry["metadata"],
  translate: MsgTr,
): ReactNode | null {
  if (isRoomViewedAction(action)) {
    const isInternal = metaBoolean(metadata, "isInternal");
    if (isInternal === true) return translate(msg`Internal`);
    return null;
  }

  if (action === "DATAROOM_INDEX_DOWNLOADED") {
    const format = metaString(metadata, "format");
    if (format === "xlsx") return translate(msg`Excel`);
    if (format === "csv") return "CSV";
    if (format === "json") return "JSON";
    return translate(msg`Index`);
  }

  if (isExpandableDownload(action)) {
    const count =
      metaNumber(metadata, "count") ?? downloadDocumentIds(metadata)?.length;
    if (count !== undefined) {
      return translate(msg`{count, plural, one {# doc} other {# docs}}`, {
        count,
      });
    }
  }

  if (action === "DATAROOM_UPDATED") {
    const rawChanges = metadata?.["changes"] ?? metadata;
    const changes = isJsonObject(rawChanges) ? rawChanges : undefined;
    if (!changes) return undefined;
    const parts: string[] = [];
    if (changes["enableQA"] === true) {
      parts.push(translate(msg`Q&A enabled`));
    } else if ("purposeType" in changes || "customPurpose" in changes) {
      parts.push(translate(msg`Purpose updated`));
    }
    if ("description" in changes) {
      parts.push(translate(msg`Description updated`));
    }
    if ("roomOnlyUploads" in changes) {
      parts.push(translate(msg`Upload settings updated`));
    }
    if (parts.length === 0) return undefined;
    return parts.join(" · ");
  }

  if (action === "DATAROOM_CREATED_FROM_TEMPLATE") {
    const sourceName = metaString(metadata, "sourceDataRoomName");
    if (sourceName) {
      return (
        <Trans>
          from <Bold>{sourceName}</Bold>
        </Trans>
      );
    }
  }

  if (action === "DATAROOM_CONTENT_TRANSFERRED") {
    const direction = metaString(metadata, "direction");
    const peer = metaString(metadata, "peerDataRoomName");
    const mode = metaString(metadata, "mode");
    const folderName = metaString(metadata, "targetFolderName");
    if (peer && (direction === "in" || direction === "out")) {
      const arrow =
        direction === "in" ? (
          mode === "copy" ? (
            <Trans>
              copied from <Bold>{peer}</Bold>
            </Trans>
          ) : (
            <Trans>
              moved from <Bold>{peer}</Bold>
            </Trans>
          )
        ) : mode === "copy" ? (
          <Trans>
            copied to <Bold>{peer}</Bold>
          </Trans>
        ) : (
          <Trans>
            moved to <Bold>{peer}</Bold>
          </Trans>
        );
      return folderName ? (
        <>
          {arrow}{" "}
          <Trans>
            in <Bold>{folderName}</Bold>
          </Trans>
        </>
      ) : (
        arrow
      );
    }
  }

  if (action === "DATAROOM_SECTION_RENAMED") {
    const previousName = metaString(metadata, "previousName");
    const section = targets?.find((x) => x.type === "dataroomSection");
    const sectionName = metaString(section?.metadata, "name") || null;
    if (previousName && sectionName) {
      return (
        <Trans>
          from <Bold>{previousName}</Bold> to <Bold>{sectionName}</Bold>
        </Trans>
      );
    }
  }

  if (action === "DATAROOM_RENAMED") {
    const previousName = metaString(metadata, "previousName");
    const room = targets?.find((t) => t.type === "dataroom");
    const roomName = metaString(room?.metadata, "name") || null;
    if (previousName && roomName) {
      return (
        <Trans>
          from <Bold>{previousName}</Bold> to <Bold>{roomName}</Bold>
        </Trans>
      );
    }
  }

  if (action === "DATAROOM_DOCUMENT_RENAMED") {
    const previousName = metaString(metadata, "previousName");
    const doc = docTarget(targets);
    if (previousName && doc?.name) {
      const docName = doc.name;
      return (
        <Trans>
          from <Bold>{previousName}</Bold> to <Bold>{docName}</Bold>
        </Trans>
      );
    }
  }

  if (action === "DATAROOM_VIEWER_DOCUMENT_RENAMED") {
    const previousName = metaString(metadata, "previousName");
    const doc = docTarget(targets);
    const source = metaString(metadata, "source");
    if (previousName && doc?.name) {
      const docName = doc.name;
      return (
        <>
          <Trans>
            from <Bold>{previousName}</Bold> to <Bold>{docName}</Bold>
          </Trans>
          {source === VIEWER_AUDIT_SOURCE.collectUpload ? (
            <>
              {" "}
              <Trans>via file request</Trans>
            </>
          ) : null}
        </>
      );
    }
  }

  if (action === "DATAROOM_MEMBER_ACCESS_CHANGED") {
    const change = metaString(metadata, "change");
    if (change === "exclude") return translate(msg`Excluded`);
    if (change === "restore") return translate(msg`Restored`);
  }

  if (action === "DATAROOM_DOCUMENT_LINK_RETARGETED") {
    const fromName = metaString(metadata, "previousDocumentName");
    const toName = metaString(metadata, "documentName");
    if (fromName && toName) {
      return (
        <Trans>
          from <Bold>{fromName}</Bold> to <Bold>{toName}</Bold>
        </Trans>
      );
    }
    if (toName)
      return (
        <Trans>
          to <Bold>{toName}</Bold>
        </Trans>
      );
    return translate(msg`Document changed`);
  }

  if (
    action === "DATAROOM_LINK_PERMISSIONS_UPDATED" ||
    action === "DATAROOM_GROUP_PERMISSIONS_UPDATED"
  ) {
    const reset = metaBoolean(metadata, "reset");
    if (reset) {
      const changeCount = metaNumber(metadata, "changeCount");
      if (changeCount != null && changeCount > 0) {
        return translate(
          msg`Reset to defaults ({count, plural, one {# item} other {# items}})`,
          { count: changeCount },
        );
      }
      return translate(msg`Reset to defaults`);
    }

    const changeCount = metaNumber(metadata, "changeCount");
    const documentCount = metaNumber(metadata, "documentCount");
    const folderCount = metaNumber(metadata, "folderCount");
    if (changeCount != null && changeCount > 0) {
      const parts: string[] = [];
      if (documentCount) {
        parts.push(
          translate(msg`{count, plural, one {# doc} other {# docs}}`, {
            count: documentCount,
          }),
        );
      }
      if (folderCount) {
        parts.push(
          translate(msg`{count, plural, one {# folder} other {# folders}}`, {
            count: folderCount,
          }),
        );
      }
      const itemLabel = translate(
        msg`{count, plural, one {# item} other {# items}}`,
        { count: changeCount },
      );
      if (parts.length > 0) {
        return `${itemLabel} (${parts.join(", ")})`;
      }
      return itemLabel;
    }
  }

  if (action === "DATAROOM_FOLDER_CREATED") {
    return folderPlacement(metaString(metadata, "parentFolderName"), translate);
  }

  if (action === "DATAROOM_FOLDER_MOVED") {
    return folderMove(
      metaString(metadata, "previousParentFolderName"),
      metaString(metadata, "targetParentFolderName"),
      translate,
    );
  }

  if (action === "DATAROOM_FOLDER_RENAMED") {
    const previousName = metaString(metadata, "previousName");
    const folder = folderTarget(targets);
    if (previousName && folder?.name) {
      const folderName = folder.name;
      return (
        <Trans>
          from <Bold>{previousName}</Bold> to <Bold>{folderName}</Bold>
        </Trans>
      );
    }
  }

  if (action === "DATAROOM_DOCUMENT_ADDED") {
    return folderPlacement(metaString(metadata, "folderName"), translate);
  }

  if (action === "DATAROOM_VIEWER_DOCUMENT_UPLOADED") {
    const source = metaString(metadata, "source");
    const isFileRequest = source === VIEWER_AUDIT_SOURCE.collectUpload;
    const folder = folderPlacement(
      metaString(metadata, "folderName"),
      translate,
    );
    return isFileRequest ? (
      <>
        <Trans>via file request</Trans> {folder}
      </>
    ) : (
      folder
    );
  }

  if (
    action === "DATAROOM_VIEWER_DOCUMENT_REPLACED" ||
    action === "DATAROOM_VIEWER_DOCUMENT_VERSION_ADDED" ||
    action === "DATAROOM_VIEWER_DOCUMENT_DELETED"
  ) {
    const source = metaString(metadata, "source");
    const previousName = metaString(metadata, "previousName");
    const doc = docTarget(targets);
    if (
      action === "DATAROOM_VIEWER_DOCUMENT_REPLACED" &&
      previousName &&
      doc?.name &&
      previousName !== doc.name
    ) {
      const docName = doc.name;
      return (
        <>
          <Trans>
            from <Bold>{previousName}</Bold> to <Bold>{docName}</Bold>
          </Trans>
          {source === VIEWER_AUDIT_SOURCE.collectUpload ? (
            <>
              {" "}
              <Trans>via file request</Trans>
            </>
          ) : null}
        </>
      );
    }
    if (source === VIEWER_AUDIT_SOURCE.collectUpload) {
      return <Trans>via file request</Trans>;
    }
  }

  if (action === "DATAROOM_DOCUMENT_MOVED") {
    return folderMove(
      metaString(metadata, "previousFolderName"),
      metaString(metadata, "targetFolderName"),
      translate,
    );
  }

  if (action === "DATAROOM_DOCUMENT_VERSION_UPLOADED") {
    const versionNumber = metaNumber(metadata, "versionNumber");
    if (versionNumber != null)
      return (
        <>
          <Bold>v{versionNumber}</Bold>
        </>
      );
  }

  if (action === "DATAROOM_DOCUMENT_VERSION_RESTORED") {
    const from = metaNumber(metadata, "previousVersionNumber");
    const to = metaNumber(metadata, "versionNumber");
    if (from != null && to != null)
      return (
        <>
          <Bold>v{from}</Bold> → <Bold>v{to}</Bold>
        </>
      );
  }

  const doc = docTarget(targets);
  if (action === "DATAROOM_DOCUMENT_VIEWED" && doc?.name) {
    return <Bold>{doc.name}</Bold>;
  }
  if (action === "DATAROOM_DOCUMENT_DOWNLOADED" && doc?.name) {
    return <Bold>{doc.name}</Bold>;
  }

  if (action === "DATAROOM_TASK_SUBMISSION_REVIEWED") {
    const decision = metaString(metadata, "decision");
    if (decision === "approve") return translate(msg`Approved`);
    if (decision === "reject") return translate(msg`Rejected`);
  }

  const boardItem = boardItemTarget(targets);
  if (action === "DATAROOM_TASK_LINK_OPENED") {
    const label = boardItem?.title || boardItem?.linkName;
    if (label) return <Bold>{label}</Bold>;
  }

  const question = questionTarget(targets);
  if (
    (action === "DATAROOM_QUESTION_ASKED" ||
      action === "DATAROOM_QUESTION_ANSWERED" ||
      action === "DATAROOM_ANSWER_UPDATED" ||
      action === "DATAROOM_ANSWER_DELETED") &&
    question?.name
  ) {
    return <Bold>{question.name}</Bold>;
  }

  return null;
}
