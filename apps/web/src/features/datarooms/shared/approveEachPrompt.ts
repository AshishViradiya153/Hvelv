"use client";

import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { toast } from "sonner";

import type { NewFilePermDoc, NewFilePermLink } from "@/features/content";
import { listApproveLinks } from "@/lib/actions/linkPerms";
import {
  invalidateOrgContent,
  invalidateRoomCaches,
} from "@/lib/query/invalidation";

export type ApproveDocMeta = {
  id: string;
  name: string;
  contentType?: string | null | undefined;
};

export function buildApproveDocs(
  input: {
    documentIdsFromDirectAdd?: string[] | undefined;
    directAddNameById?: Map<string, string> | undefined;
    documentsFromFolderAdd?: ApproveDocMeta[] | undefined;
  },
  translate: (descriptor: MessageDescriptor) => string,
): NewFilePermDoc[] {
  const byId = new Map<string, NewFilePermDoc>();

  for (const id of input.documentIdsFromDirectAdd ?? []) {
    byId.set(id, {
      id,
      name: input.directAddNameById?.get(id) ?? translate(msg`Untitled`),
    });
  }

  for (const row of input.documentsFromFolderAdd ?? []) {
    byId.set(row.id, {
      id: row.id,
      name: row.name,
      contentType: row.contentType,
    });
  }

  return [...byId.values()];
}

export async function mutateAfterContentChange(
  orgSlug: string,
  targetRoomId: string,
  options?: { sourceRoomId?: string | undefined },
): Promise<void> {
  // RoomCaches: content/live nodes/doc counts; OrgContent: library placements.
  const tasks = [
    invalidateRoomCaches(orgSlug, targetRoomId),
    invalidateOrgContent(orgSlug),
  ];

  if (options?.sourceRoomId) {
    tasks.push(invalidateRoomCaches(orgSlug, options.sourceRoomId));
  }

  await Promise.all(tasks);
}

export function approveSheetKey(
  documents: Pick<NewFilePermDoc, "id">[],
  links: Pick<NewFilePermLink, "id">[],
): string {
  return `${documents.map((document) => document.id).join(",")}:${links.map((l) => l.id).join(",")}`;
}

export function toastApproveSkipped(
  translate: (descriptor: MessageDescriptor) => string,
): void {
  toast.message(translate(msg`Skipped`), {
    description: translate(
      msg`You can set permissions for these files anytime from link file permissions.`,
    ),
  });
}

export type ApproveOpen =
  | {
      shouldDeferParentClose: true;
      dataRoomId: string;
      documents: NewFilePermDoc[];
      links: NewFilePermLink[];
    }
  | { shouldDeferParentClose: false };

export async function tryOpenApprovePrompt(params: {
  organizationId: string;
  dataRoomId: string;
  documents: NewFilePermDoc[];
  failureDescription: string;
  logLabel: string;
  translate: (descriptor: MessageDescriptor) => string;
}): Promise<ApproveOpen> {
  if (params.documents.length === 0) {
    return { shouldDeferParentClose: false };
  }

  try {
    const prompt = await listApproveLinks({
      organizationId: params.organizationId,
      dataRoomId: params.dataRoomId,
      documentIds: params.documents.map((d) => d.id),
    });

    if (prompt.success && prompt.data.links.length) {
      return {
        shouldDeferParentClose: true,
        dataRoomId: params.dataRoomId,
        documents: params.documents,
        links: prompt.data.links,
      };
    }

    if (!prompt.success) {
      toast.error(params.translate(msg`Could not open link permissions`), {
        description: prompt.error,
      });
    }
  } catch (error) {
    console.error(params.logLabel, error);
    toast.error(params.translate(msg`Could not open link permissions`), {
      description: params.failureDescription,
    });
  }

  return { shouldDeferParentClose: false };
}
