import "server-only";

import { z } from "zod";

import { HVELV_API_VERSION } from "@hvelv/shared/application";

import {
  ENDPOINT_ROLES,
  type EndpointRoleRule,
} from "@/features/auth/server/api-key/permissions/endpointRoles";

import {
  bodySchemaJson,
  pathParameters,
  registryKey,
  schemaJson,
  toHeaderParameters,
  toQueryParameters,
} from "./render";
import { agreementRoutes } from "./routes/agreementRoutes";
import { apiKeyRoutes } from "./routes/apiKeyRoutes";
import { brandKitRoutes } from "./routes/brandKitRoutes";
import { dataroomRoutes } from "./routes/dataroomRoutes";
import { documentRoutes } from "./routes/documentRoutes";
import { domainRoutes } from "./routes/domainRoutes";
import { folderRoutes } from "./routes/folderRoutes";
import { groupRoutes } from "./routes/groupRoutes";
import { linkRoutes } from "./routes/linkRoutes";
import { miscRoutes } from "./routes/miscRoutes";
import { notificationRoutes } from "./routes/notificationRoutes";
import { orgRoutes } from "./routes/orgRoutes";
import { presetRoutes } from "./routes/presetRoutes";
import { tagRoutes } from "./routes/tagRoutes";
import { uploadRoutes } from "./routes/uploadRoutes";
import { viewerRoutes } from "./routes/viewerRoutes";
import { webhookRoutes } from "./routes/webhookRoutes";
import { type RouteEntry } from "./schemas";

const ROUTES: RouteEntry[] = [
  ...miscRoutes,
  ...notificationRoutes,
  ...orgRoutes,
  ...linkRoutes,
  ...documentRoutes,
  ...uploadRoutes,
  ...dataroomRoutes,
  ...folderRoutes,
  ...apiKeyRoutes,
  ...groupRoutes,
  ...webhookRoutes,
  ...viewerRoutes,
  ...domainRoutes,
  ...tagRoutes,
  ...presetRoutes,
  ...brandKitRoutes,
  ...agreementRoutes,
];

/** Hoist fragment-local `$defs` to `components/schemas` and rewrite refs,
 * or embedded refs dangle for ref-resolving consumers (e.g. hey-api). */
/** Zod emits recursive schemas as fragment-local `$defs`; hoist them to components or refs dangle at document root. */
function hoistInlineDefs(doc: OpenApiDocument): void {
  const schemas = doc.components.schemas;
  const byContent = new Map<string, string>();
  const nameFor = (name: string, def: unknown): string => {
    const key = JSON.stringify(def);
    const existing = byContent.get(key);
    if (existing) return existing;
    let candidate = name;
    let suffix = 1;
    while (candidate in schemas && JSON.stringify(schemas[candidate]) !== key) {
      suffix += 1;
      candidate = `${name}${suffix}`;
    }
    schemas[candidate] = def;
    byContent.set(key, candidate);
    return candidate;
  };
  const rewriteRefs = (node: unknown, rename: Map<string, string>): void => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) rewriteRefs(item, rename);
      return;
    }
    const rec = node as Record<string, unknown>;
    if (typeof rec["$ref"] === "string") {
      for (const [oldName, newName] of rename) {
        if (rec["$ref"] === `#/$defs/${oldName}`) {
          rec["$ref"] = `#/components/schemas/${newName}`;
        }
      }
    }
    for (const value of Object.values(rec)) rewriteRefs(value, rename);
  };
  const queue: unknown[] = [doc.paths];
  while (queue.length > 0) {
    const node = queue.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) queue.push(item);
      continue;
    }
    const rec = node as Record<string, unknown>;
    const defs = rec["$defs"] as Record<string, unknown> | undefined;
    if (defs && typeof defs === "object" && !Array.isArray(defs)) {
      const rename = new Map<string, string>();
      const hoisted: unknown[] = [];
      for (const [name, def] of Object.entries(defs)) {
        const newName = nameFor(name, def);
        rename.set(name, newName);
        hoisted.push(schemas[newName]);
      }
      delete rec["$defs"];
      rewriteRefs(rec, rename);
      for (const def of hoisted) {
        rewriteRefs(def, rename);
        queue.push(def);
      }
    }
    queue.push(...Object.values(rec));
  }
}

export interface OpenApiDocument {
  openapi: "3.1.0";
  info: {
    title: string;
    version: string;
    description: string;
    contact?: { name: string; url: string; email: string } | undefined;
    license?: { name: string; url: string } | undefined;
    termsOfService?: string | undefined;
  };
  servers: Array<{ url: string; description?: string | undefined }>;
  tags?: Array<{ name: string; description?: string | undefined }> | undefined;
  externalDocs?: { description: string; url: string } | undefined;
  components: {
    schemas: Record<string, unknown>;
    [key: string]: unknown;
  };
  paths: Record<string, Record<string, unknown>>;
}

const API_GUIDE = [
  "Hvelv organization-scoped REST API. Authenticate with `Authorization: Bearer <key>`; the key's role permissions and dataroom/link narrowing bound every call. Out-of-scope resources answer 404, the same as missing ones.",
  "",
  '**Lists** use more than one envelope; the operation\'s response schema is authoritative. Standard cursor lists return newest first as `{ data, pagination: { nextCursor, prevCursor, hasMore, direction }, pageInfo: { hasNextPage, hasPreviousPage, startCursor, endCursor } }` (`pageInfo` mirrors the cursors for Relay-style clients, and responses carry RFC 8288 `Link: rel="next"/"prev"` headers where a neighbouring page exists). Pass `limit` (1-100, default 25) and the previous `nextCursor` as `cursor` (alias: `starting_after`); back-pages use `before` (alias: `ending_before`, values from `prevCursor`/`startCursor`) with either `order` on lists that support backward pagination. Forward-only lists answer 400 for `before`/`ending_before` instead of restarting at page 1. Offset lists use `page`/`perPage` and return `{ data: { items|rows|..., total, pageCount, servedPage } }`; some cursor lists nest rows and `nextCursor` under `data`, and notifications use a triple cursor. Cursors are signed, scoped to the list+filters+order, and expire after 30 days; a cursor from another list, an expired/tampered cursor, or a `cursor`+`before` combo is a 400 — restart traversal without a cursor. `?includeTotal=true` adds `totalCount` on lists that support it. Unknown body fields (and unknown params on lists) are a 422.',
  "",
  "**Errors** are `{ error: { code, message, details?, requestId } }`. `details` lists every invalid field by path. `requestId` is also the `X-Request-Id` header. `401` = missing/invalid key, `403` = role/plan denied (scope-narrowing misses answer `404`), `429` = rate limited (see `Retry-After`).",
  "",
  "**Retries**: send `Idempotency-Key` on POST/PATCH/DELETE (required where marked). A retry with the same key and body replays the first response for 24h (`Idempotency-Replayed: true`); the same key with a different body is a 422. Responses carrying a shown-once secret are never replayable: a same-key retry returns `idempotency_key_reuse` (422) telling you the resource was created, so create a new key.",
  "",
  "**Rate limits**: 100 req/min per API key (per resource bucket) + 600 req/min total per key + 3000 req/min per IP pre-auth. A 429 carries `X-RateLimit-*` headers and `Retry-After`. Limits are not per-plan yet; plan-gated features return 403.",
  "",
  '**ETags**: row-versioned detail GETs carry `ETag: "<rowVersion>"` as a write token for `If-Match`. Catalog list GETs (tags, link-presets, watermark-configs, documents by-ids, contact detail) additionally answer conditional GETs with `304`; all other responses are `private, no-store` and ignore `If-None-Match`.',
  "",
  "**Safe concurrent edits**: send a resource's `ETag` as `If-Match` on PATCH or DELETE (where documented). If someone changed it since your GET, you get a 412 instead of silently overwriting their edit; GET again, reapply, and retry. Without `If-Match`, the last write wins.",
  "",
  "**Uploads** go straight to storage: POST /uploads, PUT the bytes to the returned URLs, then finalize with POST /documents or POST /documents/{id}/versions. `POST /upload-image` returns the unwrapped payload on the signed-in dashboard's session transport, and `{ data }` on bearer.",
  "**Dashboard session transport** on `GET /documents/{id}/visits`, `GET /links/{id}/visits`, and `GET /datarooms/{id}/visits/{viewId}/documents` returns the dashboard DTO as `{ data }` (required by the dashboard tables); bearer returns the `analyticsPage` envelope declared in each operation's 200 schema.",
  "",
  "**Webhooks**: bodies are `{ type, eventId, timestamp, apiVersion, organizationId, webhookId, data, workspace?, userId?, updatedFields? }` (see the `WebhookEvent` schema). Signed per [Standard Webhooks](https://www.standardwebhooks.com): `webhook-id` and `Idempotency-Key` (both the delivery id, stable across retries; dedupe on either), `webhook-timestamp` (seconds), `webhook-signature` (space-separated `v1,<base64>` tokens; HMAC-SHA256 of `id.timestamp.rawBody` keyed with the base64-decoded secret after `whsec_`). During the 24h after a rotation one token per secret is sent. Reject timestamps older than 300s. The `standardwebhooks` and `svix` libraries verify these directly; `@hvelv/shared/webhooks/verify` provides the signing helpers. 429/5xx and network errors are retried for ~12h with backoff; an endpoint failing continuously for 5 days is disabled.",
  "",
  `**Versioning & deprecation**: URL-pinned \`/api/v1\`. The \`Hvelv-Version\` header is stamped on every response (current: \`${
    HVELV_API_VERSION
  }\`); pin it if you depend on exact behavior — unknown values are refused with \`400\`. Breaking changes ship in a new major path with >=12 months notice. Additive fields are always safe.`,
].join("\n");

const errorResponseSchema = z.object({
  error: z.object({
    code: z
      .string()
      .describe(
        "Runtime error code. See `/errors` for the catalogue; `image_*` are internal proxy codes and billing action codes may appear as `billing.*`.",
      ),
    message: z.string(),
    details: z
      .array(
        z.object({
          path: z
            .string()
            .describe("Dot path of the field; empty for the whole body."),
          code: z.string(),
          message: z.string(),
        }),
      )
      .optional()
      .describe("Every invalid field (422)."),
    requestId: z.string().optional(),
    type: z.string().optional().describe("RFC 9457 stable URI"),
    title: z.string().optional().describe("RFC 9457 human summary"),
    status: z.number().int().optional().describe("Mirrors the HTTP status"),
    detail: z.string().optional().describe("Same as message."),
    instance: z.string().optional().describe("The requestId."),
  }),
});

/** Writes that honor `If-Match` (see `lib/api/rowVersion.ts`). */
const REQUIRED_IF_MATCH_WRITES: ReadonlySet<string> = new Set([
  "POST /v1/documents/:id/versions/:versionId/restore",
]);

const CONDITIONAL_WRITES: ReadonlySet<string> = new Set([
  "PATCH /v1/links/:id",
  "DELETE /v1/links/:id",
  "PATCH /v1/documents/:id",
  "PATCH /v1/folders/:id",
  "DELETE /v1/folders/:id",
  "PATCH /v1/datarooms/:id",
  "PATCH /v1/groups/:id",
  "DELETE /v1/groups/:id",
  "DELETE /v1/documents/:id",
  "DELETE /v1/datarooms/:id",
  "POST /v1/documents/:id/restore",
  "POST /v1/documents/:id/versions/:versionId/restore",
  "PATCH /v1/webhooks/:id",
  "DELETE /v1/webhooks/:id",
]);

/** Top-level 201s with a single-resource GET carry `Location`; nested creates omit it. */
const CREATES_WITH_LOCATION: ReadonlySet<string> = new Set([
  "POST /v1/links",
  "POST /v1/documents",
  "POST /v1/datarooms",
  "POST /v1/folders",
  "POST /v1/groups",
  "POST /v1/api-keys",
  "POST /v1/documents/:id/versions",
  "POST /v1/links/:id/duplicate",
]);

const ERROR_REF = { $ref: "#/components/schemas/Error" };
const HVelvVersionHeader = {
  "Hvelv-Version": { $ref: "#/components/headers/Hvelv-Version" },
};

const REQUEST_ID_HEADER = {
  "X-Request-Id": { $ref: "#/components/headers/X-Request-Id" },
  ...HVelvVersionHeader,
};

const SUCCESS_HEADERS = {
  ...REQUEST_ID_HEADER,
  "X-RateLimit-Limit": { $ref: "#/components/headers/X-RateLimit-Limit" },
  "X-RateLimit-Remaining": {
    $ref: "#/components/headers/X-RateLimit-Remaining",
  },
  "X-RateLimit-Reset": { $ref: "#/components/headers/X-RateLimit-Reset" },
};
const ETAG_HEADER = {
  ETag: { $ref: "#/components/headers/ETag" },
};
const ERROR_RESPONSE = {
  description: "Error",
  headers: REQUEST_ID_HEADER,
  content: { "application/json": { schema: ERROR_REF } },
};

let cached: OpenApiDocument | null = null;

const TAG_DESCRIPTIONS: Record<string, string> = {
  Organizations: "Organization bound to the calling API key.",
  Links:
    "Share links for documents and datarooms, permissions, invitations, visits.",
  Documents: "Library documents, uploads, versions, downloads.",
  Datarooms: "Virtual datarooms, analytics, visits, audit logs.",
  Folders: "Library and dataroom folders.",
  Groups: "Viewer groups and membership.",
  Viewers: "Recipients / contacts who viewed content.",
  Webhooks:
    "Read-only webhook endpoints, events, deliveries, and dead letters.",
  "API Keys": "Session-admin API key management (secrets shown once).",
  Errors: "Published error catalogue (RFC 9457-flavored).",
  Analytics: "Engagement analytics scoped to datarooms, documents, links.",
  Domains: "Custom domains for viewer links: connect, verify, validate.",
  Downloads: "Bulk ZIP downloads: progress, retry, cancel, revoke.",
  Exports:
    "Generated exports (bulk downloads, contact lists) and their download grants.",
  Batch: "Bulk create/update endpoints with per-item results.",
  Tags: "Organization tags applied to links, documents, and datarooms.",
  "Link Presets": "Reusable link settings templates applied at creation.",
  "Brand Kits": "Viewer branding kits (logo, banner, layout, appearance).",
  Notifications: "The calling user's notification feed and unread count.",
  Agreements: "Agreement documents and their viewer acceptances.",
  Members: "Organization members, invitations, and owned-content transfer.",
  Invitations: "Pending member invitations (organization-scoped).",
  Contacts: "People who viewed, downloaded, or uploaded through links.",
  Content: "Library and personal content nodes.",
  Nodes: "Library and personal node mutations and lookups.",
  Storage: "Organization storage settings and audit trail.",
  Watermarks: "Watermark presets.",
  Workbench: "Dashboard workbench metadata.",
  Other: "Operations not covered by a dedicated tag.",
};

function tagForPath(path: string): string {
  const seg = path.split("/")[1] ?? "";
  switch (seg) {
    case "organizations":
      return "Organizations";
    case "links":
      return "Links";
    case "documents":
    case "uploads":
    case "upload-image":
      return "Documents";
    case "nodes":
      return "Nodes";
    case "content":
      return "Content";
    case "contacts":
      return "Contacts";
    case "visits":
    case "collect-visits":
      return "Analytics";
    case "storage":
      return "Storage";
    case "watermark-configs":
      return "Watermarks";
    case "workbench":
      return "Workbench";
    case "link-invitation-settings":
    case "link-invitation-templates":
      return "Links";
    case "datarooms":
      if (
        path.includes("/analytics/") ||
        path.includes("/visits") ||
        path.includes("/audit-logs")
      )
        return "Analytics";
      return "Datarooms";
    case "folders":
      return "Folders";
    case "groups":
      return "Groups";
    case "viewers":
      return "Viewers";
    case "webhooks":
      return "Webhooks";
    case "domains":
      return "Domains";
    case "downloads":
      return "Downloads";
    case "exports":
      return "Exports";
    case "batch":
      return "Batch";
    case "tags":
      return "Tags";
    case "link-presets":
      return "Link Presets";
    case "brand-kits":
      return "Brand Kits";
    case "notifications":
      return "Notifications";
    case "agreements":
      return "Agreements";
    case "members":
      return "Members";
    case "invitations":
      return "Invitations";
    case "api-keys":
      return "API Keys";
    case "errors":
      return "Errors";
    default:
      return "Other";
  }
}

function responseSchemaJson(
  schema: z.core.$ZodType,
): ReturnType<typeof schemaJson> {
  try {
    return schemaJson(schema, "output");
  } catch {
    // A transform has no JSON-Schema output form; its input shape is the
    // closest representable contract.
    return schemaJson(schema, "input");
  }
}

function summaryFor(operationId: string): string {
  const words = operationId
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase());
  return words;
}

export function getOpenApiDocument(): OpenApiDocument {
  if (!cached) {
    const paths: Record<string, Record<string, unknown>> = {};
    const tagSet = new Set<string>();
    for (const route of ROUTES) {
      const tag = tagForPath(route.path);
      tagSet.add(tag);
      const key = registryKey(route.method, route.path);
      const operation: Record<string, unknown> = {
        tags: [tag],
        summary: summaryFor(route.operationId),
        operationId: route.operationId,
        description: route.description,
      };
      if (route.public) {
        operation["security"] = [];
        operation["x-public"] = true;
      } else if (route.bearer && !route.sessionOnly) {
        const rule = (
          key in ENDPOINT_ROLES
            ? ENDPOINT_ROLES[key as keyof typeof ENDPOINT_ROLES]
            : undefined
        ) as EndpointRoleRule | undefined;
        if (!rule) {
          throw new Error(`openapi: ${key} missing from role registry`);
        }
        operation["security"] = [{ bearerAuth: [] }];
        if (rule.minRole) {
          operation["x-required-role"] = rule.minRole;
        }
      } else {
        operation["x-auth"] = "session";
      }
      const isMutating =
        route.method === "post" ||
        route.method === "patch" ||
        route.method === "delete";
      // Conditional GET is opt-in (etagSnapshot routes only); elsewhere
      // ETag is an If-Match token — advertising 304 would mislead SDKs.
      const conditionalGet = route.conditional === true;
      const parameters = [
        ...(route.query ? toQueryParameters(route.query) : []),
        ...(route.header ? toHeaderParameters(route.header) : []),
        ...pathParameters(route.path, route.params),
        {
          name: "Hvelv-Version",
          in: "header",
          required: false,
          schema: {
            type: "string",
            description:
              "Pin the API contract; unknown values are refused with 400.",
          },
        },
        ...(route.requireIdempotencyKey
          ? [
              {
                name: "Idempotency-Key",
                in: "header",
                required: true,
                schema: {
                  type: "string",
                  minLength: 1,
                  maxLength: 256,
                  description:
                    "Required. Client-generated key; identical requests replay the first response for 24h.",
                },
              },
            ]
          : route.bearer && isMutating
            ? [
                {
                  name: "Idempotency-Key",
                  in: "header",
                  required: false,
                  schema: {
                    type: "string",
                    minLength: 1,
                    maxLength: 256,
                    description:
                      "Optional. If sent, identical retries replay the first response for 24h (safe retries on PATCH/DELETE).",
                  },
                },
              ]
            : []),
        ...(CONDITIONAL_WRITES.has(key)
          ? [
              {
                name: "If-Match",
                in: "header",
                required: REQUIRED_IF_MATCH_WRITES.has(key),
                schema: {
                  type: "string",
                  description: REQUIRED_IF_MATCH_WRITES.has(key)
                    ? "Required. The versioned `ETag` from a single-resource GET; a stale value is refused with 412."
                    : "Optional. The versioned `ETag` from a single-resource GET; if it changed since, the write is refused with 412 instead of overwriting.",
                },
              },
            ]
          : []),
        ...(conditionalGet
          ? [{ $ref: "#/components/parameters/IfNoneMatch" }]
          : []),
      ];
      if (parameters.length > 0) operation["parameters"] = parameters;
      if (route.body || route.bodyContent) {
        const content: Record<string, { schema?: unknown }> = {};
        if (route.body) {
          content["application/json"] = {
            schema: bodySchemaJson(route.body),
          };
        }
        for (const [mediaType, media] of Object.entries(
          route.bodyContent ?? {},
        )) {
          content[mediaType] = media.schema
            ? { schema: schemaJson(media.schema) }
            : {};
        }
        operation["requestBody"] = {
          required: route.bodyRequired ?? true,
          content,
        };
      }
      // Public meta routes send only X-Request-Id; rate-limit headers are not emitted there.
      const headers =
        route.bearer && !route.sessionOnly && !route.public
          ? SUCCESS_HEADERS
          : REQUEST_ID_HEADER;
      // Auto errors mirror the gateway; explicit route responses win.
      const autoErrorResponses: Record<string, unknown> = {};
      const putAuto = (status: string, response: Record<string, unknown>) => {
        if (!(status in route.responses)) autoErrorResponses[status] = response;
      };
      const rateLimitedResponse = {
        ...ERROR_RESPONSE,
        description: "Rate limit exceeded; back off for `Retry-After` seconds",
        headers: {
          ...REQUEST_ID_HEADER,
          "Retry-After": {
            description: "Seconds to wait before retrying.",
            schema: { type: "integer" },
          },
        },
      };
      const validationResponse = {
        ...ERROR_RESPONSE,
        description:
          "Request body failed validation; `details` lists every invalid field",
      };
      if (route.public) {
        putAuto("429", rateLimitedResponse);
      } else if (route.bearer && !route.sessionOnly) {
        putAuto("401", {
          ...ERROR_RESPONSE,
          description: "Missing, invalid, or expired API key",
        });
        putAuto("403", {
          ...ERROR_RESPONSE,
          description:
            "API key role lacks the required permission for this operation",
        });
        if (isMutating && route.body) {
          putAuto("422", validationResponse);
        }
        putAuto("429", rateLimitedResponse);
      } else {
        putAuto("401", {
          ...ERROR_RESPONSE,
          description: "Authentication required (session)",
        });
        putAuto("403", {
          ...ERROR_RESPONSE,
          description: "Session user is not an organization admin",
        });
        if (isMutating && route.body) {
          putAuto("422", validationResponse);
        }
        putAuto("429", rateLimitedResponse);
      }
      operation["responses"] = {
        ...Object.fromEntries(
          Object.entries(route.responses).map(([status, response]) => {
            const numericStatus = Number(status);
            const notModified = status === "304";
            const failure =
              !(numericStatus >= 200 && numericStatus < 300) && !notModified;
            const loc =
              status === "201" && CREATES_WITH_LOCATION.has(key)
                ? { Location: { $ref: "#/components/headers/Location" } }
                : {};
            // Failures are always the JSON error envelope; successes may be
            // files (csv/xlsx), so each declared media type is kept.
            const content: Record<string, { schema?: unknown }> = {};
            if (failure) {
              content["application/json"] = { schema: ERROR_REF };
            } else {
              if (response.schema) {
                content["application/json"] = {
                  schema: responseSchemaJson(response.schema),
                };
              }
              for (const [mediaType, media] of Object.entries(
                response.content ?? {},
              )) {
                content[mediaType] = media.schema
                  ? { schema: schemaJson(media.schema, "output") }
                  : {};
              }
            }
            return [
              status,
              {
                description: response.description,
                // ETag is declared only on 304: a 200 carries one only when the
                // handler is row-versioned or TTL-cached (see etagSnapshot).
                headers: notModified
                  ? { ...REQUEST_ID_HEADER, ...ETAG_HEADER }
                  : failure
                    ? REQUEST_ID_HEADER
                    : { ...headers, ...loc },
                ...(Object.keys(content).length > 0 ? { content } : {}),
              },
            ];
          }),
        ),
        ...(conditionalGet
          ? {
              "304": {
                description:
                  "Not modified. The cached representation is still valid; the response has no body.",
                headers: { ...headers, ...ETAG_HEADER },
              },
            }
          : {}),
        ...(CONDITIONAL_WRITES.has(key)
          ? {
              "412": {
                ...ERROR_RESPONSE,
                description: "`If-Match` no longer matches; GET and retry",
              },
            }
          : {}),
        ...autoErrorResponses,
        "4XX": { $ref: "#/components/responses/Error" },
        "5XX": { $ref: "#/components/responses/Error" },
      };
      paths[route.path] = {
        ...(paths[route.path] ?? {}),
        [route.method]: operation,
      };
    }
    const sortedPaths = Object.fromEntries(
      Object.entries(paths)
        .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
        .map(([path, methods]) => [
          path,
          Object.fromEntries(
            Object.entries(methods).sort(([left], [right]) =>
              left < right ? -1 : left > right ? 1 : 0,
            ),
          ),
        ]),
    );
    const document: OpenApiDocument = {
      openapi: "3.1.0",
      info: {
        title: "Hvelv API",
        version: HVELV_API_VERSION,
        description: API_GUIDE,
        contact: {
          name: "Hvelv Support",
          url: "https://hvelv.io",
          email: "support@hvelv.io",
        },
        license: {
          name: "AGPL-3.0-only",
          url: "https://www.gnu.org/licenses/agpl-3.0.html",
        },
        termsOfService: "https://hvelv.io/terms",
      },
      servers: [{ url: "/api/v1", description: "Production (same origin)" }],
      tags: [...tagSet]
        .sort()
        .map((name) => ({ name, description: TAG_DESCRIPTIONS[name] ?? "" })),
      externalDocs: {
        description: "Hvelv documentation",
        url: "https://hvelv.io",
      },
      components: {
        securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } },
        responses: { Error: ERROR_RESPONSE },
        schemas: {
          Error: {
            ...schemaJson(errorResponseSchema, "output"),
            example: {
              error: {
                code: "not_found",
                message: "Resource not found.",
                requestId: "req_01HXYZEXAMPLE",
              },
            },
          },
          WebhookEvent: {
            type: "object",
            description:
              "Webhook request body. The delivery id is the `webhook-id` header.",
            required: [
              "type",
              "eventId",
              "timestamp",
              "apiVersion",
              "organizationId",
              "webhookId",
              "data",
            ],
            properties: {
              type: { type: "string", example: "link.created" },
              eventId: {
                type: "string",
                description:
                  "Stable per event; shared by every endpoint's delivery.",
                example: "01900000-0000-7000-8000-000000000000",
              },
              timestamp: {
                type: "string",
                format: "date-time",
                description: "When the change happened, not when it was sent.",
                example: "2026-11-09T00:00:00.000Z",
              },
              apiVersion: {
                type: "string",
                example: HVELV_API_VERSION,
              },
              organizationId: { type: "string", example: "org_123" },
              webhookId: { type: "string", example: "wh_123" },
              data: {
                type: "object",
                additionalProperties: true,
                description:
                  "Event-specific payload (camelCase); the subject sits under its object name, e.g. `data.link`.",
              },
              workspace: {
                type: "object",
                properties: {
                  slug: { type: "string" },
                  name: { type: "string" },
                },
              },
              userId: { type: "string" },
              updatedFields: { type: "array", items: { type: "string" } },
            },
            example: {
              type: "link.created",
              eventId: "01900000-0000-7000-8000-000000000000",
              timestamp: "2026-11-09T00:00:00.000Z",
              apiVersion: HVELV_API_VERSION,
              organizationId: "org_123",
              webhookId: "wh_123",
              data: { link: { id: "link_123", linkType: "DOCUMENT_LINK" } },
            },
          },
        },
        parameters: {
          IfNoneMatch: {
            name: "If-None-Match",
            in: "header",
            required: false,
            description:
              "Optional. The `ETag` from an earlier GET; returns 304 with no body when the representation is unchanged. `*` matches any existing representation.",
            schema: { type: "string" },
          },
        },
        headers: {
          "Hvelv-Version": {
            description:
              "API contract version stamped on every response. Clients may pin it with the `Hvelv-Version` request header; unknown values get `400`.",
            schema: { type: "string", example: HVELV_API_VERSION },
          },
          ETag: {
            description:
              "Strong validator for this representation. Send it as `If-None-Match` to revalidate; on versioned resources it also satisfies `If-Match` on writes.",
            schema: { type: "string" },
          },
          "X-Request-Id": {
            description:
              "Correlates this response with our logs; quote it to support.",
            schema: { type: "string" },
          },
          "X-RateLimit-Limit": {
            description:
              "Requests allowed in the current window for this key and resource.",
            schema: { type: "integer" },
          },
          "X-RateLimit-Remaining": {
            description: "Requests left in the current window.",
            schema: { type: "integer" },
          },
          "X-RateLimit-Reset": {
            description: "Unix time (seconds) when the window resets.",
            schema: { type: "integer" },
          },
          Location: {
            description: "URL of the newly created resource (201 responses).",
            schema: { type: "string" },
          },
          "Retry-After": {
            description: "Seconds to wait before retrying after a 429.",
            schema: { type: "integer" },
          },
        },
      },
      paths: sortedPaths,
    };
    hoistInlineDefs(document);
    cached = document;
  }
  return cached;
}
