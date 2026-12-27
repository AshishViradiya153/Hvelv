import "server-only";

import { type DbOrTx } from "@hvelv/db";

import { isPersonalOnlyDocument } from "@/features/content/server/nodes/service/helpers/libraryPlacement";
import { buildDispatch, type Dispatch } from "@/lib/webhooks/buildDispatch";
import { emitWebhook } from "@/lib/webhooks/emit";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";
import type {
  DataroomDownloadedEvent,
  DocumentDownloadedEvent,
  FolderDownloadedEvent,
  LinkViewedEvent,
} from "@/lib/webhooks/eventPayloads";

type Workspace = { slug: string; name: string };
type ViewerRef = {
  id: string | null;
  email: string | null;
  name: string | null;
};
type LinkRef = { id: string; link_type: string };

type DownloadArgs = {
  tx: DbOrTx;
  organizationId: string;
  workspace?: Workspace | undefined;
  viewer: ViewerRef;
  link?: LinkRef | undefined;
  dataroom?: { id: string; name?: string | null | undefined } | undefined;
  documentIds?: string[] | undefined;
};

/** Shared record shape for `<object>.downloaded`: subject under its object name. */
function downloadRecord(
  object: "document" | "folder" | "dataroom",
  subject: { id: string; name: string | null },
  args: DownloadArgs,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    organization_id: args.organizationId,
    // Extras first: canonical subject/viewer below always win.
    ...(args.dataroom ? { dataroom: args.dataroom } : {}),
    ...(args.documentIds ? { document_ids: args.documentIds } : {}),
    [object]: { id: subject.id, name: subject.name },
    ...(args.link ? { link: args.link } : {}),
    ...extra,
    viewer: args.viewer,
  };
}

export function emitFolderDownload(
  args: DownloadArgs & { folder: { id: string; name: string | null } },
): Promise<void> {
  return emitWebhook({
    tx: args.tx,
    organizationId: args.organizationId,
    workspace: args.workspace,
    operation: { object: "folder", action: "downloaded" },
    record: downloadRecord(
      "folder",
      args.folder,
      args,
    ) as FolderDownloadedEvent,
  });
}

export async function emitDocDownload(
  args: DownloadArgs & { document: { id: string; name: string | null } },
): Promise<void> {
  if (
    await isPersonalOnlyDocument(args.tx, args.organizationId, args.document.id)
  )
    return;
  await emitWebhook({
    tx: args.tx,
    organizationId: args.organizationId,
    workspace: args.workspace,
    operation: { object: "document", action: "downloaded" },
    record: downloadRecord(
      "document",
      args.document,
      args,
    ) as DocumentDownloadedEvent,
  });
}

export function emitRoomDownload(
  args: DownloadArgs & {
    dataroom: { id: string; name: string | null };
    documentIds?: string[] | undefined;
  },
): Promise<void> {
  return emitWebhook({
    tx: args.tx,
    organizationId: args.organizationId,
    workspace: args.workspace,
    operation: { object: "dataroom", action: "downloaded" },
    record: downloadRecord(
      "dataroom",
      args.dataroom,
      args,
      args.documentIds ? { document_ids: args.documentIds } : {},
    ) as DataroomDownloadedEvent,
  });
}

export type LinkViewEvent = {
  link: {
    id: string;
    document_id: string | null;
    dataroom_id: string | null;
    link_type: string;
  };
  viewer: ViewerRef;
  agreement: {
    enabled: boolean;
    accepted: boolean;
    document_id: string | null;
  };
  dataroom?: { id: string } | undefined;
};

/** The link fields a link-viewed event reads, in either relation casing. */
type ViewedLink = {
  id: string;
  linkType: string;
  documentId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  enableAgreement?: boolean | null | undefined;
  agreementDocumentId?: string | null | undefined;
  organization?: Workspace | null | undefined;
  Organization?: Workspace | null | undefined;
};

/** The one link-viewed event shape; `dataroomId` overrides the link's room. */
export function linkViewEventArgs(
  organizationId: string,
  link: ViewedLink,
  opts: {
    viewer: ViewerRef;
    agreementAccepted?: boolean | null | undefined;
    documentId?: string | null | undefined;
    dataroomId?: string | null | undefined;
    dataroom?: { id: string } | undefined;
  },
): {
  organizationId: string;
  workspace?: Workspace | undefined;
} & LinkViewEvent {
  const org = link.organization ?? link.Organization;
  return {
    organizationId,
    workspace: org ? { slug: org.slug, name: org.name } : undefined,
    link: {
      id: link.id,
      document_id:
        opts.documentId !== undefined
          ? opts.documentId
          : (link.documentId ?? null),
      dataroom_id:
        opts.dataroomId !== undefined
          ? opts.dataroomId
          : (link.dataRoomId ?? null),
      link_type: link.linkType,
    },
    viewer: opts.viewer,
    agreement: {
      enabled: Boolean(link.enableAgreement),
      accepted: Boolean(
        link.enableAgreement &&
        link.agreementDocumentId &&
        opts.agreementAccepted,
      ),
      document_id: link.agreementDocumentId ?? null,
    },
    ...(opts.dataroom ? { dataroom: opts.dataroom } : {}),
  };
}

function linkViewRecord(
  organizationId: string,
  args: LinkViewEvent,
): LinkViewedEvent {
  return {
    organization_id: organizationId,
    ...(args.dataroom ? { dataroom: args.dataroom } : {}),
    link: args.link,
    viewer: args.viewer,
    agreement: args.agreement,
  };
}

/** Callers pass their tx so the check commits with the write. */

export async function buildLinkViewDispatch(
  tx: DbOrTx,
  args: {
    organizationId: string;
    workspace?: Workspace | undefined;
    userId?: string | null | undefined;
    /** Deterministic dedupe seed (the view id): post-commit SSR/session
     * paths retry-render and must not mint duplicate link.viewed events. */
    eventIdSeed?: string | undefined;
  } & LinkViewEvent,
): Promise<Dispatch | null> {
  if (
    args.link.document_id &&
    (await isPersonalOnlyDocument(
      tx,
      args.organizationId,
      args.link.document_id,
    ))
  ) {
    return null;
  }
  return buildDispatch({
    tx,
    organizationId: args.organizationId,
    operation: { object: "link", action: "viewed" },
    payload: linkViewRecord(args.organizationId, args),
    userId: args.userId,
    workspace: args.workspace,
    eventIdSeed: args.eventIdSeed,
  });
}

export async function emitLinkView(
  args: {
    tx: DbOrTx;
    organizationId: string;
    workspace?: Workspace | undefined;
    eventIdSeed?: string | undefined;
  } & LinkViewEvent,
): Promise<void> {
  enqueueWebhooks(
    args.organizationId,
    await buildLinkViewDispatch(args.tx, args),
  );
}

export type QaAskedEvent = {
  dataroom: { id: string; name: string | null };
  question: { id: string; text: string };
  askedBy: {
    type: "USER" | "VIEWER";
    id: string;
    email?: string | null | undefined;
    name?: string | null | undefined;
  };
  link?: { id: string } | undefined;
};

/** Runs inside the question-creation tx. */
export async function buildQaAskedDispatch(
  tx: DbOrTx,
  args: {
    organizationId: string;
    userId?: string | null | undefined;
  } & QaAskedEvent,
): Promise<Dispatch | null> {
  return buildDispatch({
    tx,
    organizationId: args.organizationId,
    operation: { object: "dataroom", action: "question_asked" },
    payload: {
      organization_id: args.organizationId,
      ...(args.link ? { link: args.link } : {}),
      dataroom: args.dataroom,
      question: { id: args.question.id, text: args.question.text },
      asked_by: args.askedBy,
    },
    userId: args.userId,
  });
}

export type QaAnsweredEvent = {
  dataroom: { id: string; name: string | null };
  question: { id: string; text: string };
  answer: { id: string; text: string };
  answeredBy: {
    id: string;
    email?: string | null | undefined;
    name?: string | null | undefined;
  };
};

/** Runs inside the answer mutation tx. */
export async function buildQaAnsweredDispatch(
  tx: DbOrTx,
  args: {
    organizationId: string;
    userId?: string | null | undefined;
  } & QaAnsweredEvent,
): Promise<Dispatch | null> {
  return buildDispatch({
    tx,
    organizationId: args.organizationId,
    operation: { object: "dataroom", action: "question_answered" },
    payload: {
      organization_id: args.organizationId,
      dataroom: args.dataroom,
      question: { id: args.question.id, text: args.question.text },
      answer: { id: args.answer.id, text: args.answer.text },
      answered_by: args.answeredBy,
    },
    userId: args.userId,
  });
}

export async function emitViewerCreated(args: {
  tx: DbOrTx;
  organizationId: string;
  workspace?: Workspace | undefined;
  viewer: { id: string; email: string | null; name: string | null };
  documentId?: string | null | undefined;
}): Promise<void> {
  if (
    args.documentId &&
    (await isPersonalOnlyDocument(
      args.tx,
      args.organizationId,
      args.documentId,
    ))
  ) {
    return;
  }
  await emitWebhook({
    tx: args.tx,
    organizationId: args.organizationId,
    workspace: args.workspace,
    // Viewer row id is stable across flow retries: dedupe on it.
    eventIdSeed: `viewer-created:${args.viewer.id}`,
    operation: { object: "viewer", action: "created" },
    record: {
      organization_id: args.organizationId,
      viewer: args.viewer,
    },
  });
}
