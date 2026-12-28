<h1 align="center">@hvelv/sdk</h1>

<p align="center">
  <strong>Official TypeScript SDK for the Hvelv API.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/npm/v/%40hvelv/sdk?color=CB3837&amp;logo=npm&amp;logoColor=white" alt="npm version" />
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.12-339933?logo=node.js&amp;logoColor=white" alt="Node.js 22.12+" />
  <img src="https://img.shields.io/badge/ESM-module-blue" alt="ESM" />
  <img src="https://img.shields.io/badge/License-MIT-blue" alt="License: MIT" />
</p>

The resource surface is generated from the
[OpenAPI snapshot](https://github.com/AshishViradiya153/Hvelv/blob/main/packages/sdk/openapi.json),
so every API-key v1 operation has a typed method.

- Node.js 22.12+ (uses native `fetch`)
- ESM, zero runtime dependencies
- Typed resources, errors, cursor pages, retries, and multipart uploads

## Contents

- [Install](#install)
- [Quick start](#quick-start)
- [Authentication](#authentication)
- [Configuration](#configuration)
- [Resources](#resources)
- [Pagination](#pagination)
- [Errors](#errors)
- [Retries and idempotency](#retries-and-idempotency)
- [Uploads](#uploads)
- [Webhooks](#webhooks)
- [Raw requests](#raw-requests)
- [Versioning](#versioning)
- [Development](#development)
- [License](#license)

## Install

```bash
pnpm add @hvelv/sdk
```

## Quick start

```ts
import { HvelvClient } from "@hvelv/sdk";

const hvelv = new HvelvClient({ apiKey: process.env.HVELV_API_KEY! });

const page = await hvelv.links.list({ limit: 25 });
for await (const link of page) {
  console.log(link.id, link.name);
}
```

The default API root is `https://app.hvelv.io/api/v1`. Point it at another
deployment with `baseUrl`:

```ts
const hvelv = new HvelvClient({
  apiKey: process.env.HVELV_API_KEY!,
  baseUrl: "http://localhost:3000/api/v1",
});
```

## Authentication

Create an organization API key under **Settings → Developers → API Keys** and
pass it as `apiKey`. The client sends it as `Authorization: Bearer <key>` on
every request. Dashboard-session-only endpoints are not callable with an API
key; the SDK exposes the API-key surface only.

```ts
const org = await hvelv.organizations.getCurrent();
```

## Configuration

| Option           | Default                       | Purpose                                         |
| ---------------- | ----------------------------- | ----------------------------------------------- |
| `apiKey`         | required                      | Organization API key.                           |
| `baseUrl`        | `https://app.hvelv.io/api/v1` | API root.                                       |
| `apiVersion`     | none (server current)         | Optional `Hvelv-Version` pin.                   |
| `timeout`        | `60000`                       | Per-attempt timeout in milliseconds.            |
| `maxRetries`     | `2`                           | Retries after the first attempt.                |
| `retryBaseDelay` | `500`                         | Exponential backoff base in milliseconds.       |
| `maxRetryDelay`  | `30000`                       | Backoff and `Retry-After` ceiling.              |
| `fetch`          | global `fetch`                | Custom fetch (proxies, runtimes).               |
| `headers`        | none                          | Extra headers on every request.                 |
| `hooks`          | none                          | `onRequest`, `onResponse`, `onRetry` observers. |

Per-call overrides live on the final `options` argument: `signal`, `timeout`,
`maxRetries`, `headers`, `idempotencyKey`, `ifMatch`, `ifNoneMatch`, and
`hvelvVersion`. The raw request methods also accept `responseType`.

## Resources

`HvelvClient` exposes one namespace per API tag:

```ts
hvelv.agreements;
hvelv.analytics;
hvelv.brandKits;
hvelv.contacts;
hvelv.content;
hvelv.datarooms;
hvelv.documents;
hvelv.domains;
hvelv.errors;
hvelv.folders;
hvelv.groups;
hvelv.invitations;
hvelv.linkPresets;
hvelv.links;
hvelv.members;
hvelv.nodes;
hvelv.notifications;
hvelv.organizations;
hvelv.tags;
hvelv.viewers;
hvelv.watermarks;
hvelv.webhooks;
hvelv.workbench;
```

Dashboard-session-only operations are excluded from the SDK; they are not callable
with an organization API key.

Method names drop the resource noun: `links.list()`, `links.get(id)`,
`documents.createUpload()`, `documents.addVersion(id, body)`, and so on. Each
method carries the API summary, description, path, and operation id in its
editor documentation.

Domain aliases are exported too: `Link`, `Document`, `Dataroom`, `Folder`,
`Group`, `Viewer`, `Webhook`, `WebhookDelivery`, `Tag`, `LinkPreset`,
`BrandKit`, `Organization`, `LinkPermission`, `LinkVisit`, `DocumentVisit`,
`DataroomVisit`, and `CollectVisit`. Use them for function signatures instead
of repeating `OperationResult<"...">`.

Detail methods accept `fields`; the response is then a sparse subset of the
declared type, so treat omitted top-level keys as absent. Sparse list rows use
`listProjected` / `iterateProjected`; the normal list methods stay fully typed.

## Pagination

List methods return a `CursorPage`. It is both a page and an async iterable:

```ts
const page = await hvelv.documents.list({ limit: 100 });
console.log(page.data, page.pagination, page.pageInfo, page.totalCount);

for await (const document of page) {
  // follows pagination.direction and fetches each next page
}
```

Every list also has an iterator that starts from the first page:

```ts
for await (const document of hvelv.documents.iterate()) {
  // ...
}
```

Manual paging is available with `page.nextPage()`. Cursors are opaque and
expire after 30 days; restart without a cursor if the API answers `400`.

## Errors

All failures extend `HvelvError` and keep `status`, `code`, `requestId`,
`details`, `headers`, `body`, `retryable`, and `retryAfter`.

```ts
import {
  HvelvError,
  HvelvNotFoundError,
  HvelvRateLimitError,
  HvelvValidationError,
} from "@hvelv/sdk";

try {
  await hvelv.links.get("link_123");
} catch (error) {
  if (error instanceof HvelvNotFoundError) {
    // 404
  } else if (error instanceof HvelvRateLimitError) {
    console.log(error.retryAfter);
  } else if (error instanceof HvelvValidationError) {
    console.log(error.details);
  } else if (error instanceof HvelvError) {
    console.log(error.requestId);
  }
}
```

Pass `ifNoneMatch` for conditional GETs; an unchanged representation answers
`304` and surfaces as `HvelvNotModifiedError`. Use `requestRaw` if you need the
bare response instead.

Available classes: `HvelvConfigurationError`, `HvelvAuthenticationError`,
`HvelvPermissionError`, `HvelvPlanLimitError`, `HvelvNotFoundError`,
`HvelvConflictError`, `HvelvPreconditionFailedError`, `HvelvValidationError`,
`HvelvRateLimitError`, `HvelvServerError`, `HvelvNotModifiedError`,
`HvelvConnectionError`, `HvelvTimeoutError`, `HvelvAbortError`,
`HvelvUploadError`, and `HvelvWebhookError`.

## Retries and idempotency

The transport retries `408`, `425`, `429`, `500`, `502`, `503`, and `504`,
plus network failures, timeouts, and in-progress idempotency claims. Retries
respect `Retry-After` and use exponential backoff with jitter; a `Retry-After`
longer than `maxRetryDelay` is surfaced instead of retried early.

Mutations (`POST`, `PATCH`, `PUT`, `DELETE`) automatically get one
`Idempotency-Key` that is reused across every retry of that call. Supply your
own for cross-process retries:

```ts
await hvelv.links.create(
  { documentId: "doc_123", linkType: "DOCUMENT_LINK" },
  { idempotencyKey: "create-link-orders-42" },
);
```

Pass `idempotencyKey: false` to opt out. `POST` and `PATCH` without a key are
not retried, because the server may already have applied them; `GET`, `PUT`,
and `DELETE` remain retryable because HTTP defines them as safe or idempotent.

## Uploads

`uploadDocument` runs the whole presigned flow: create the upload, PUT each
part to storage with the returned headers, then finalize the document.

```ts
const document = await hvelv.uploadDocument({
  data: await readFile("pitch.pdf"),
  fileName: "pitch.pdf",
  name: "Investor pitch",
  folderId: "folder_123",
});

await hvelv.uploadDocumentVersion(document.id, {
  data: await readFile("pitch-v2.pdf"),
  fileName: "pitch-v2.pdf",
  versionName: "Q4 update",
});
```

`data` accepts `Uint8Array`, `ArrayBuffer`, `Blob`, or
`{ stream: ReadableStream<Uint8Array>, size: number }`. Presigned part uploads
use `options.concurrency` (default 3) for in-memory data; streams upload
sequentially because they can only be read forward. `options.fetch` overrides
the fetch used for presigned PUTs. Storage PUTs have no default timeout; pass
`timeout` to bound them.

## Webhooks

Verify Standard Webhooks signatures against the exact raw request body:

```ts
import { verifyWebhook } from "@hvelv/sdk";

const event = await verifyWebhook({
  payload: rawBody,
  headers: request.headers,
  secret: process.env.HVELV_WEBHOOK_SECRET!,
});
```

`isValidWebhookSignature` returns a boolean when you only need the check.
Timestamps outside 300 seconds are rejected by default (`toleranceSeconds`).
Use Web Crypto; Node 22.12+ provides it.

## Raw requests

For endpoints that return files, or when you need headers:

```ts
const bytes = await hvelv.requestBytes({
  method: "GET",
  path: "/documents/{id}/preview",
  pathParams: { id: "doc_123" },
});

const response = await hvelv.requestRaw({
  method: "GET",
  path: "/links",
  query: { limit: 10 },
});
```

`requestRaw` returns the final response for non-2xx statuses too; pass
`throwOnError: true` if you want the raw path to throw.

`request<T>()` unwraps a single-key `{ data }` envelope, returns JSON, text, or
bytes based on `Content-Type`, and supports raw request methods with
`responseType: "json" | "text" | "bytes"`.

Every operation in the current snapshot has a modeled success response.
`API_OPERATIONS` records `responseModeled` per operation. Use `requestBytes` or
`requestRaw` when you need the transport shape rather than a modeled payload.

## Versioning

The SDK follows the server's current `Hvelv-Version` by default. The API keeps
additive changes compatible and announces breaking changes at least 12 months
ahead. Pin `apiVersion` (or per-call `hvelvVersion`) only when you need exact
contract behavior.

## Development

```bash
pnpm --filter @hvelv/sdk generate   # openapi.json -> typed resources
pnpm --filter @hvelv/sdk check-types
pnpm --filter @hvelv/sdk lint
```

`openapi.json` is the SDK contract snapshot. Refresh it with
`pnpm openapi:sync`, then run `generate` and review the diff. `API_OPERATIONS`
exposes the generated operation manifest (method, path, resource, method name,
pagination, iterator, and whether a response body is modeled) for tooling.

Releases are published from this monorepo via `.github/workflows/sdk-release.yml`
by pushing a `sdk-v<version>` tag from `main`.

### First-time npm bootstrap

npm requires a package to exist before a GitHub Actions trusted publisher can be
registered, so `@hvelv/sdk` must be created once from a maintainer machine:

1. Publish a minimal `0.0.0` placeholder from a temporary directory containing
   only a `package.json` (`name: @hvelv/sdk`, `version: 0.0.0`, `license: MIT`,
   `publishConfig.access: public`) and a `README.md`:

   ```bash
   npm publish --access public   # 2FA required
   ```

2. Register the trusted publisher (npm >= 11.15, account 2FA enabled; a
   granular access token with bypass 2FA will not work here):

   ```bash
   npm trust github @hvelv/sdk \
     --repo AshishViradiya153/Hvelv \
     --file sdk-release.yml \
     --env npm-release \
     --allow-publish
   npm trust list @hvelv/sdk
   ```

   Or configure the same owner/repo/workflow/environment with the `publish`
   permission on npmjs.com → `@hvelv/sdk` → Settings → Trusted publishers.

3. Push `sdk-v0.1.0` from `main`. Every release after the bootstrap is published
   by `.github/workflows/sdk-release.yml` using OIDC with provenance — never
   `npm publish` locally.

## License

MIT.
