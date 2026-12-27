import type {
  WebhookObjectAction,
  WebhookObjectName,
} from "@hvelv/shared/webhooks/events";

/** Stored record shape of every emitted event (snake_case; camelized on the
 * wire by buildOutbound). Keyed by object/action from the shared catalog. */

type OrganizationScoped = { organization_id: string };

export type WebhookViewerRef = {
  id: string | null;
  email: string | null;
  name: string | null;
};

type LinkRef = { id: string; link_type: string };

/** Link snapshot fields; optional ones appear when the caller's row has them. */
export type WebhookLinkSnapshot = {
  id: string;
  document_id: string | null;
  dataroom_id: string | null;
  link_type: string;
  name?: string | undefined;
  is_active?: boolean | undefined;
  is_archived?: boolean | undefined;
  allow_download?: boolean | undefined;
  audience_type?: string | undefined;
  group_id?: string | undefined;
  domain_id?: string | undefined;
  expires_at?: string | undefined;
  has_password?: true | undefined;
  previous_document_id?: string | undefined;
};

export type WebhookDocumentSnapshot = {
  id: string;
  node_id?: string | null | undefined;
  name: string | null;
  description?: string | null | undefined;
  owner_id?: string | null | undefined;
  is_archived?: boolean | undefined;
  download_only?: boolean | undefined;
  dataroom_id?: string | null | undefined;
  primary_version?: { id: string; versionNumber: number } | null | undefined;
};

export type WebhookFolderSnapshot = {
  id: string;
  node_id?: string | null | undefined;
  name: string | null;
  parent_id?: string | null | undefined;
};

export type WebhookDataroomSnapshot = {
  id: string;
  name: string | null;
  description?: string | null | undefined;
  is_archived?: boolean | undefined;
  enable_qa?: boolean | undefined;
  purpose_type?: string | null | undefined;
};

export type WebhookGroupSnapshot = {
  id: string;
  name: string | null;
  description?: string | null | undefined;
  dataroom_id?: string | null | undefined;
  allow_for_everyone?: boolean | undefined;
  member_count?: number | undefined;
};

export type WebhookViewerSnapshot = {
  id: string;
  email: string | null;
  name?: string | null | undefined;
};

type LinkRecordEvent = OrganizationScoped & { link: WebhookLinkSnapshot };

export type LinkViewedEvent = OrganizationScoped & {
  dataroom?: { id: string } | undefined;
  link: {
    id: string;
    document_id: string | null;
    dataroom_id: string | null;
    link_type: string;
  };
  viewer: WebhookViewerRef;
  agreement: {
    enabled: boolean;
    accepted: boolean;
    document_id: string | null;
  };
};

type LinkDownloadedEvent =
  | (OrganizationScoped & {
      link: LinkRef;
      viewer: WebhookViewerRef;
      document: { id: string; name: string | null };
    })
  | (OrganizationScoped & {
      link: { id: string };
      download: { id: string };
      dataroom_id: string | null;
    });

export type DocumentRecordEvent = OrganizationScoped & {
  document: WebhookDocumentSnapshot;
};

export type DocumentDownloadedEvent = OrganizationScoped & {
  dataroom?: { id: string; name?: string | null | undefined } | undefined;
  document_ids?: string[] | undefined;
  document: { id: string; name: string | null };
  link?: LinkRef | undefined;
  viewer: WebhookViewerRef;
};

type DocumentVersionAddedEvent = OrganizationScoped & {
  document: {
    id: string;
    name: string | null;
    versionId: string;
    versionNumber: number;
  };
};

type DocumentVersionRestoredEvent = {
  document: {
    id: string;
    name: string | null;
    versionId: string;
    fromVersionNumber: number;
    toVersionNumber: number;
    operationId: string | null;
  };
  actorKind: string;
  source: string;
};

export type FolderRecordEvent = OrganizationScoped & {
  folder: WebhookFolderSnapshot;
};

export type FolderDownloadedEvent = OrganizationScoped & {
  dataroom?: { id: string; name?: string | null | undefined } | undefined;
  document_ids?: string[] | undefined;
  folder: { id: string; name: string | null };
  link?: LinkRef | undefined;
  viewer: WebhookViewerRef;
};

export type DataroomRecordEvent = OrganizationScoped & {
  dataroom: WebhookDataroomSnapshot;
};

export type DataroomDownloadedEvent = OrganizationScoped & {
  document_ids?: string[] | undefined;
  dataroom: { id: string; name: string | null };
  link?: LinkRef | undefined;
  viewer: WebhookViewerRef;
};

type DataroomQuestionAskedEvent = OrganizationScoped & {
  link?: { id: string } | undefined;
  dataroom: { id: string; name: string | null };
  question: { id: string; text: string };
  asked_by: {
    type: "USER" | "VIEWER";
    id: string;
    email?: string | null | undefined;
    name?: string | null | undefined;
  };
};

type DataroomQuestionAnsweredEvent = OrganizationScoped & {
  dataroom: { id: string; name: string | null };
  question: { id: string; text: string };
  answer: { id: string; text: string };
  answered_by: {
    id: string;
    email?: string | null | undefined;
    name?: string | null | undefined;
  };
};

type DataroomTaskSubmittedEvent = OrganizationScoped & {
  dataroom: { id: string };
  item: { id: string };
  submission: { id: string };
  document: { id: string };
  viewer: { id: string };
};

type DataroomTaskReviewedEvent = OrganizationScoped & {
  dataroom: { id: string };
  item: { id: string };
  submission: { id: string };
  reviewer: { id: string };
};

type DataroomTaskClosedEvent = OrganizationScoped & {
  dataroom: { id: string };
  item: { id: string };
  reviewer: { id: string };
};

type TestPingEvent = OrganizationScoped & {
  test: { webhook_id: string; requested_by: string };
};

export type ViewerRecordEvent = OrganizationScoped & {
  viewer: WebhookViewerSnapshot;
};

export type GroupRecordEvent = OrganizationScoped & {
  group: WebhookGroupSnapshot;
};

type MemberJoinedEvent = OrganizationScoped & {
  member: { id: string; role: "owner" | "admin" | "member" };
};

type MemberInvitedEvent = OrganizationScoped & {
  member: {
    invitation_id: string;
    email: string;
    role: "owner" | "admin" | "member";
  };
};

type MemberRoleChangedEvent = OrganizationScoped & {
  member: {
    id: string;
    role: "owner" | "admin" | "member";
    previous_role: "owner" | "admin" | "member";
  };
};

type MemberRemovedEvent = OrganizationScoped & {
  member: { id: string; role: "owner" | "admin" | "member" };
};

type SubscriptionEvent = OrganizationScoped & {
  subscription: {
    id: string;
    status: string;
    plan: string | null;
    current_period_end: string | null;
    cancel_at_period_end: boolean;
    trial_end: string | null;
  };
};

type ExportReadyEvent = OrganizationScoped & {
  export: { id: string; type: string; expires_at: string };
};

type FileUploadedEvent = OrganizationScoped & {
  file: { id: string; name: string | null };
  document: { id: string; name: string | null };
  uploader: { id: string | null };
  destination: {
    dataroom_id: string | null;
    folder_id: string | null;
    board_item_id: string | null;
  };
};

type AgreementAcceptedEvent = OrganizationScoped & {
  agreement: { id: string; document_id: string };
  viewer: { email: string | null; name: string | null };
  view: { id: string };
};

type DomainEvent = OrganizationScoped & {
  domain: { id: string; slug: string };
};

export type WebhookEventPayloads = {
  link: {
    created: LinkRecordEvent;
    updated: LinkRecordEvent;
    viewed: LinkViewedEvent;
    duplicated: LinkRecordEvent;
    archived: LinkRecordEvent;
    unarchived: LinkRecordEvent;
    activated: LinkRecordEvent;
    deactivated: LinkRecordEvent;
    retargeted: LinkRecordEvent;
    downloaded: LinkDownloadedEvent;
  };
  document: {
    created: DocumentRecordEvent;
    updated: DocumentRecordEvent;
    trashed: DocumentRecordEvent;
    restored: DocumentRecordEvent;
    permanently_deleted: DocumentRecordEvent;
    downloaded: DocumentDownloadedEvent;
    version_added: DocumentVersionAddedEvent;
    version_restored: DocumentVersionRestoredEvent;
  };
  folder: {
    created: FolderRecordEvent;
    updated: FolderRecordEvent;
    trashed: FolderRecordEvent;
    restored: FolderRecordEvent;
    permanently_deleted: FolderRecordEvent;
    downloaded: FolderDownloadedEvent;
  };
  dataroom: {
    created: DataroomRecordEvent;
    updated: DataroomRecordEvent;
    deleted: DataroomRecordEvent;
    archived: DataroomRecordEvent;
    unarchived: DataroomRecordEvent;
    downloaded: DataroomDownloadedEvent;
    question_asked: DataroomQuestionAskedEvent;
    question_answered: DataroomQuestionAnsweredEvent;
    task_submitted: DataroomTaskSubmittedEvent;
    task_approved: DataroomTaskReviewedEvent;
    task_rejected: DataroomTaskReviewedEvent;
    task_waived: DataroomTaskClosedEvent;
    task_closed: DataroomTaskClosedEvent;
  };
  test: {
    ping: TestPingEvent;
  };
  viewer: {
    created: ViewerRecordEvent;
    updated: ViewerRecordEvent;
    archived: ViewerRecordEvent;
    unarchived: ViewerRecordEvent;
  };
  group: {
    created: GroupRecordEvent;
    updated: GroupRecordEvent;
    deleted: GroupRecordEvent;
    archived: GroupRecordEvent;
    unarchived: GroupRecordEvent;
  };
  member: {
    invited: MemberInvitedEvent;
    joined: MemberJoinedEvent;
    role_changed: MemberRoleChangedEvent;
    removed: MemberRemovedEvent;
  };
  subscription: {
    created: SubscriptionEvent;
    updated: SubscriptionEvent;
    canceled: SubscriptionEvent;
    past_due: SubscriptionEvent;
  };
  export: {
    ready: ExportReadyEvent;
  };
  file: {
    uploaded: FileUploadedEvent;
  };
  agreement: {
    accepted: AgreementAcceptedEvent;
  };
  domain: {
    verified: DomainEvent;
    deleted: DomainEvent;
  };
};

/** Payload shape for one event, distributed over the object so generic
 * emitters resolve `WebhookEventPayloads[O]` at each concrete action. */
export type WebhookEventPayloadOf<
  O extends WebhookObjectName,
  A extends WebhookObjectAction<O>,
> = O extends WebhookObjectName
  ? A extends WebhookObjectAction<O>
    ? WebhookEventPayloads[O][A & keyof WebhookEventPayloads[O]]
    : never
  : never;

/** Record CRUD events built by `objectDispatch` pair an object with its own subject kind. */
export type WebhookRecordPayloads = {
  document: DocumentRecordEvent;
  folder: FolderRecordEvent;
  dataroom: DataroomRecordEvent;
  group: GroupRecordEvent;
  viewer: ViewerRecordEvent;
};

export type WebhookRecordActions = {
  document:
    "created" | "updated" | "trashed" | "restored" | "permanently_deleted";
  folder:
    "created" | "updated" | "trashed" | "restored" | "permanently_deleted";
  dataroom: "created" | "updated" | "deleted" | "archived" | "unarchived";
  group: "created" | "updated" | "deleted" | "archived" | "unarchived";
  viewer: "created" | "updated" | "archived" | "unarchived";
};

/** Compile-time guard: the payload map must cover every catalog action;
 * a missing entry fails this assignment. */
type _WebhookPayloadsCoverCatalog = WebhookEventPayloads extends {
  [O in WebhookObjectName]: Record<WebhookObjectAction<O>, unknown>;
}
  ? true
  : never;
const _webhookPayloadsCoverCatalog: _WebhookPayloadsCoverCatalog = true;
void _webhookPayloadsCoverCatalog;

/** Guard the record-action/payload pairs used by `objectDispatch`. */
type _WebhookRecordActionsMatchPayloads = {
  [
    K in keyof WebhookRecordPayloads
  ]: WebhookRecordActions[K] extends WebhookObjectAction<K>
    ? {
        [
          A in WebhookRecordActions[K] & keyof WebhookEventPayloads[K]
        ]: WebhookEventPayloads[K][A] extends WebhookRecordPayloads[K]
          ? true
          : never;
      }[WebhookRecordActions[K] & keyof WebhookEventPayloads[K]]
    : never;
};
const _webhookRecordActionsMatchPayloads: _WebhookRecordActionsMatchPayloads = {
  document: true,
  folder: true,
  dataroom: true,
  group: true,
  viewer: true,
};
void _webhookRecordActionsMatchPayloads;
