<p align="center">
  <a href="https://www.hvelv.io">
    <img src="https://raw.githubusercontent.com/AshishViradiya153/Hvelv/main/apps/web/public/logo-icon-black-444.svg" width="80" alt="Hvelv" />
  </a>
</p>

<h1 align="center">@hvelv/sdk</h1>

<p align="center">
  <strong>Official TypeScript SDK for the Hvelv API</strong><br />
  Secure document sharing and virtual data rooms, open source.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@hvelv/sdk"><img src="https://img.shields.io/npm/v/%40hvelv/sdk?color=CB3837&amp;logo=npm&amp;logoColor=white" alt="npm version" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.12-339933?logo=node.js&amp;logoColor=white" alt="Node.js 22.12+" />
  <img src="https://img.shields.io/badge/ESM-module-blue" alt="ESM" />
  <img src="https://img.shields.io/badge/provenance-SLSA--v1-2ea44f?logo=github&amp;logoColor=white" alt="SLSA provenance" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue" alt="License: MIT" /></a>
</p>

<p align="center">
  <a href="https://www.hvelv.io">Website</a>
  · <a href="https://docs.hvelv.io/api-reference">Documentation</a>
  · <a href="https://app.hvelv.io/api/v1/openapi.json">OpenAPI</a>
  · <a href="https://www.npmjs.com/package/@hvelv/sdk">npm</a>
  · <a href="https://github.com/AshishViradiya153/Hvelv">GitHub</a>
  · <a href="./CHANGELOG.md">Changelog</a>
  · <a href="https://github.com/AshishViradiya153/Hvelv/blob/main/SECURITY.md">Security</a>
</p>

Generated from Hvelv's OpenAPI snapshot — typed resources, cursor pagination,
retries with idempotency keys, presigned uploads, and Standard Webhooks
verification. ESM, zero runtime dependencies.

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

Create an organization API key in **Settings → Developers → API Keys** (sent as
`Authorization: Bearer <key>`). Default API root is
`https://app.hvelv.io/api/v1`; override with `baseUrl`.

## Highlights

- **Typed API** — generated from
  [openapi.json](https://github.com/AshishViradiya153/Hvelv/blob/main/packages/sdk/openapi.json)
  for every API-key operation, with full editor documentation.
- **Pagination** — `CursorPage` is async-iterable
  (`for await (const doc of hvelv.documents.iterate())`).
- **Reliable requests** — automatic retries, `Retry-After` handling, and stable
  `Idempotency-Key` on mutations.
- **Uploads** — `hvelv.uploadDocument({ data, fileName })` handles presigned
  multipart flows.
- **Webhooks** — `verifyWebhook({ payload, headers, secret })` using Web Crypto
  (Standard Webhooks).

See [docs.hvelv.io/api-reference](https://docs.hvelv.io/api-reference) for the
full API and SDK reference.

## Development

```bash
pnpm --filter @hvelv/sdk generate   # regenerate from openapi.json
pnpm --filter @hvelv/sdk run prepublishOnly
```

Releases are published from `main` via `.github/workflows/sdk-release.yml` on
signed `sdk-v<version>` tags with npm OIDC provenance.

## License

MIT — see [LICENSE](./LICENSE). Hvelv itself is AGPL-3.0-only.
