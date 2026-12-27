const WEBHOOK_OBJECTS = [
  "link",
  "document",
  "folder",
  "dataroom",
  "test",
  "viewer",
  "group",
  "member",
  "subscription",
  "export",
  "file",
  "agreement",
  "domain",
] as const;

export type WebhookObjectName = (typeof WEBHOOK_OBJECTS)[number];

const _WEBHOOK_ACTION_NAMES = [
  "created",
  "updated",
  "trashed",
  "restored",
  "permanently_deleted",
  "version_added",
  "version_restored",
  "deleted",
  "viewed",
  "duplicated",
  "archived",
  "unarchived",
  "activated",
  "deactivated",
  "downloaded",
  "retargeted",
  "question_asked",
  "question_answered",
  "task_submitted",
  "task_approved",
  "task_rejected",
  "task_waived",
  "task_closed",
  "invited",
  "joined",
  "role_changed",
  "removed",
  "accepted",
  "verified",
  "ready",
  "uploaded",
  "canceled",
  "past_due",
  "ping",
  "*",
] as const;

export type WebhookActionName = (typeof _WEBHOOK_ACTION_NAMES)[number];

export const WEBHOOK_EVENT_CATALOG = {
  link: [
    "created",
    "updated",
    "viewed",
    "duplicated",
    "archived",
    "unarchived",
    "activated",
    "deactivated",
    "retargeted",
    "downloaded",
    "*",
  ],
  document: [
    "created",
    "updated",
    "trashed",
    "restored",
    "permanently_deleted",
    "downloaded",
    "version_added",
    "version_restored",
    "*",
  ],
  folder: [
    "created",
    "updated",
    "trashed",
    "restored",
    "permanently_deleted",
    "downloaded",
    "*",
  ],
  dataroom: [
    "created",
    "updated",
    "deleted",
    "downloaded",
    "archived",
    "unarchived",
    "question_asked",
    "question_answered",
    "task_submitted",
    "task_approved",
    "task_rejected",
    "task_waived",
    "task_closed",
    "*",
  ],
  test: ["ping", "*"],
  viewer: ["created", "updated", "archived", "unarchived", "*"],
  group: ["created", "updated", "deleted", "archived", "unarchived", "*"],
  member: ["invited", "joined", "role_changed", "removed", "*"],
  subscription: ["created", "updated", "canceled", "past_due", "*"],
  export: ["ready", "*"],
  file: ["uploaded", "*"],
  agreement: ["accepted", "*"],
  domain: ["verified", "deleted", "*"],
} as const satisfies Record<WebhookObjectName, readonly WebhookActionName[]>;

/** Concrete (non-wildcard) actions allowed for one object. */
export type WebhookObjectAction<O extends WebhookObjectName> = Exclude<
  (typeof WEBHOOK_EVENT_CATALOG)[O][number],
  "*"
>;

/** Concrete event name, e.g. "link.created". */
export type WebhookEventName = {
  [O in WebhookObjectName]: `${O}.${WebhookObjectAction<O>}`;
}[WebhookObjectName];

/** Catalog-valid event discriminator, e.g. { object: "link", action: "viewed" }. */
export type WebhookEventOperation = {
  [O in WebhookObjectName]: {
    [A in WebhookObjectAction<O>]: { object: O; action: A };
  }[WebhookObjectAction<O>];
}[WebhookObjectName];

function webhookEventName(
  object: WebhookObjectName,
  action: WebhookActionName,
): WebhookEventName {
  return `${object}.${action}` as WebhookEventName;
}

/** Every concrete (non-wildcard) event name, e.g. "link.created". */
export const WEBHOOK_EVENT_NAMES: readonly WebhookEventName[] = (
  Object.keys(WEBHOOK_EVENT_CATALOG) as WebhookObjectName[]
).flatMap((object) =>
  (WEBHOOK_EVENT_CATALOG[object] as readonly WebhookActionName[])
    .filter((action) => action !== "*")
    .map((action) => webhookEventName(object, action)),
);

function isKnownWebhookObject(value: string): value is WebhookObjectName {
  return (WEBHOOK_OBJECTS as readonly string[]).includes(value);
}

/** All actions any object can emit (concrete only). Used to validate "*.action". */
const KNOWN_ACTIONS: ReadonlySet<string> = new Set(
  (Object.keys(WEBHOOK_EVENT_CATALOG) as WebhookObjectName[]).flatMap(
    (object) =>
      WEBHOOK_EVENT_CATALOG[object].filter((action) => action !== "*"),
  ),
);

export type WebhookPattern = { object: string; action: string };

/** Parse a subscription pattern ("link.created", "link.*", "*.*"); null when malformed or unknown. */
export function parseWebhookPattern(pattern: string): WebhookPattern | null {
  const trimmed = pattern.trim();
  const dot = trimmed.lastIndexOf(".");
  if (dot <= 0 || dot === trimmed.length - 1) return null;
  const object = trimmed.slice(0, dot);
  const action = trimmed.slice(dot + 1);
  if (!object || !action || /\s/.test(object) || /\s/.test(action)) {
    return null;
  }
  if (object !== "*" && !isKnownWebhookObject(object)) return null;
  if (action === "*") return { object, action };
  if (object === "*") {
    return KNOWN_ACTIONS.has(action) ? { object, action } : null;
  }
  const allowed = WEBHOOK_EVENT_CATALOG[object];
  return (allowed as readonly string[]).includes(action)
    ? { object, action }
    : null;
}

/** Concrete events the patterns receive, plus `test.ping`. */
export function eventNamesMatching(patterns: readonly string[]): string[] {
  const subscribed = new Set(patterns);
  const matches = WEBHOOK_EVENT_NAMES.filter((name) => {
    const dot = name.indexOf(".");
    const object = name.slice(0, dot);
    const action = name.slice(dot + 1);
    return (
      subscribed.has(name) ||
      subscribed.has(`${object}.*`) ||
      subscribed.has(`*.${action}`) ||
      subscribed.has("*.*")
    );
  });
  if (!matches.includes("test.ping")) matches.push("test.ping");
  return matches.sort((a, b) => a.localeCompare(b));
}
