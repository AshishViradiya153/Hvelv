import type { ReactNode } from "react";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  metaNumber,
  metaString,
  metaStringArray,
  type AuditLogEntry,
} from "@/features/analytics";
import { actionContext } from "@/features/datarooms/components/room/audit-log/Constants";
import { BOARD_TASK_STATUS_OPTIONS } from "@/features/datarooms/lib";
import { isJsonObject } from "@/lib/types/jsonValue";

const STATUS_LABELS = new Map<string, MessageDescriptor>(
  BOARD_TASK_STATUS_OPTIONS.map(
    (option) => [option.value, option.label] as const,
  ),
);

const ACTION_TYPE_LABELS: Partial<Record<string, MessageDescriptor>> = {
  LINK: msg`Link`,
  FILE_DOWNLOAD: msg`File download`,
  FILE_UPLOAD: msg`Upload file`,
};

function statusLabel(value: string | undefined, translate: MsgTr): string {
  if (!value) return "";
  const descriptor = STATUS_LABELS.get(value);
  return descriptor ? translate(descriptor) : value;
}

function actionTypeLabel(
  value: string | undefined,
  translate: MsgTr,
): string | undefined {
  if (!value) return undefined;
  const descriptor = ACTION_TYPE_LABELS[value];
  return descriptor ? translate(descriptor) : value;
}

/** Row detail: shared audit context plus task-specific change summaries. */
export function taskActivityContext(
  log: AuditLogEntry,
  translate: MsgTr,
): ReactNode | null {
  const base = actionContext(log.action, log.targets, log.metadata, translate);
  const metadata = log.metadata;

  if (log.action === "DATAROOM_TASK_UPDATED" && isJsonObject(metadata)) {
    const changes = isJsonObject(metadata["changes"])
      ? metadata["changes"]
      : metadata;
    const parts: string[] = [];

    const status = isJsonObject(changes["status"])
      ? changes["status"]
      : undefined;
    if (status) {
      const previous = statusLabel(metaString(status, "previous"), translate);
      const current = statusLabel(metaString(status, "current"), translate);
      if (previous && current) {
        const statusWord = translate(msg`Status`);
        parts.push(`${statusWord}: ${previous} → ${current}`);
      }
    }
    if ("title" in changes) parts.push(translate(msg`Title updated`));
    if ("description" in changes) {
      parts.push(translate(msg`Description updated`));
    }
    if ("startAt" in changes) parts.push(translate(msg`Start date updated`));
    if ("dueAt" in changes) parts.push(translate(msg`Due date updated`));
    if ("sectionId" in changes) parts.push(translate(msg`Section changed`));
    const assignees = isJsonObject(changes["assignees"])
      ? changes["assignees"]
      : undefined;
    if (assignees) {
      const added = metaStringArray(assignees, "added")?.length ?? 0;
      const removed = metaStringArray(assignees, "removed")?.length ?? 0;
      if (added > 0) {
        parts.push(
          translate(
            msg`{count, plural, one {# assignee added} other {# assignees added}}`,
            { count: added },
          ),
        );
      }
      if (removed > 0) {
        parts.push(
          translate(
            msg`{count, plural, one {# assignee removed} other {# assignees removed}}`,
            { count: removed },
          ),
        );
      }
    } else if ("assignees" in changes) {
      parts.push(translate(msg`Assignees updated`));
    }
    if ("requestStatus" in changes) {
      parts.push(translate(msg`Request status updated`));
    }

    if (parts.length > 0) return parts.join(" · ");
  }

  if (
    log.action === "DATAROOM_TASK_ARCHIVED" ||
    log.action === "DATAROOM_TASK_RESTORED"
  ) {
    const childCount = metaNumber(metadata, "childCount");
    if (childCount) {
      return translate(
        msg`{count, plural, one {# subtask} other {# subtasks}} included`,
        { count: childCount },
      );
    }
  }

  if (
    log.action === "DATAROOM_TASK_ACTION_UPSERTED" &&
    isJsonObject(metadata)
  ) {
    const type = actionTypeLabel(metaString(metadata, "actionType"), translate);
    const linkName = metaString(metadata, "linkName");
    const parts = [type, linkName].filter((part): part is string =>
      Boolean(part),
    );
    if (parts.length > 0) return parts.join(" · ");
  }

  if (log.action.startsWith("DATAROOM_TASK_COMMENT_")) {
    const comment = log.targets?.find(
      (target) => target.type === "boardComment",
    );
    const preview = metaString(comment?.metadata, "name");
    if (preview) return `“${preview}”`;
  }

  return base;
}
