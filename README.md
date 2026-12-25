<p align="center">
  <img src="./apps/web/public/brand-64x64.png" width="64" alt="Hvelv" />
</p>

<h1 align="center">Hvelv</h1>

<p align="center">
  <strong>Secure document sharing and virtual data rooms, open source.</strong>
</p>

<p align="center">
  <a href="https://www.hvelv.io">Website</a>
  · <a href="https://cal.com/ashish-from-hvelv/30min">Book a call</a>
  · <a href="#quick-start">Quick start</a>
  · <a href="#api--sdk">API &amp; SDK</a>
  · <a href="https://x.com/arv153">X / Twitter</a>
  · <a href="./CONTRIBUTING.md">Contributing</a>
  · <a href="./SECURITY.md">Security</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/License-AGPL--3.0--only-blue" alt="License: AGPL-3.0-only" />
  <img src="https://img.shields.io/badge/Node.js-24-339933?logo=node.js&amp;logoColor=white" alt="Node.js 24" />
  <img src="https://img.shields.io/badge/pnpm-10-F69220?logo=pnpm&amp;logoColor=white" alt="pnpm 10" />
  <img src="https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&amp;logoColor=white" alt="TypeScript" />
</p>

![Hvelv — The secure way to share documents and data rooms](./apps/web/public/og.png)

## What is Hvelv?

Hvelv is an open-source alternative to DocSend-style document sharing tools for
teams that share sensitive material with investors, customers, and partners.

Share a document or an entire data room as a link, decide who can view or
download it, require an agreement before access, and see how recipients engage
with every page — all from one workspace.

Use the hosted cloud at [hvelv.io](https://www.hvelv.io), or self-host the full
stack under the AGPL-3.0 license.

## Features

- **Secure links** — password and email verification, expiring links, allow/deny
  lists, custom domains, branded link presets, and per-link download controls.
- **Data rooms** — nested folder trees, room groups and permissions, Q&amp;A,
  tasks, comments, audit logs, index files, and room duplication or transfer.
- **Document delivery** — multipart presigned uploads, version history,
  in-browser previews for PDFs, sheets, and media, watermarks, screenshot
  protection, and screen fencing.
- **Agreements &amp; access gating** — click-to-accept NDAs and other agreements
  required before a viewer opens a link.
- **Engagement analytics** — page-level views, time on page, playback drop-off,
  visit exports, and viewer dashboards backed by Tinybird.
- **Sharing &amp; organization** — contacts, groups, invitations, file requests,
  tags and taxonomy, custom roles, and API keys.
- **Developer platform** — v1 REST API, generated
  [TypeScript SDK](./packages/sdk/README.md), scoped API keys, cursor
  pagination, idempotency keys, and Standard Webhooks.
- **Teams &amp; billing** — passkeys, 2FA, Google/LinkedIn/Apple sign-in,
  Stripe plans with seats and trials, optional private S3 storage, AI-assisted
  folder structure, and 28 Lingui locale catalogs.

## Quick start

Prerequisites: [Node.js 24](https://nodejs.org/) (`nvm use`) and
[pnpm 10](https://pnpm.io/) (`corepack enable`).

1. Install dependencies and create your local env file:

   ```bash
   pnpm install
   cp apps/web/.env.example apps/web/.env.local
   ```

2. Set the three required secrets in `apps/web/.env.local`. Each must be at
   least 32 characters; env validation fails fast while they are empty:

   ```bash
   openssl rand -base64 32   # BETTER_AUTH_SECRET
   openssl rand -base64 32   # PASSWORD_SECRET
   openssl rand -base64 32   # DATA_ENCRYPTION_KEY
   ```

3. Start local Postgres in one terminal (embedded Postgres, no Docker needed):

   ```bash
   pnpm db:up
   ```

   Or use Docker with `pnpm db:docker:up`. Leave it running; press `Ctrl-C` to
   stop the embedded instance.

4. In a second terminal, apply migrations and start the app:

   ```bash
   pnpm db:deploy
   pnpm dev
   ```

The app is at [http://localhost:3000](http://localhost:3000). Development mail
is printed to the terminal instead of being sent. Optional integrations —
object storage (S3/R2), Resend, Stripe, Tinybird, Trigger.dev, Gotenberg, and
Gemini — are configured through `apps/web/.env.local`; see the inline comments
in [`apps/web/.env.example`](./apps/web/.env.example). Database tooling reuses
`apps/web/.env.local`; a separate [`packages/db/.env`](./packages/db/.env.example)
is only needed to override the migration URL (for example, a direct Neon URL).
To wipe and rebuild the local database from the baseline, run
`pnpm db:reset --yes`.

## API &amp; SDK

The v1 API contract lives in [`packages/sdk/openapi.json`](./packages/sdk/openapi.json).
The generated [`@hvelv/sdk`](./packages/sdk/README.md) is published for TypeScript
and Node.js 22.12+:

```bash
pnpm add @hvelv/sdk
```

```ts
import { HvelvClient } from "@hvelv/sdk";

const hvelv = new HvelvClient({ apiKey: process.env.HVELV_API_KEY! });

for await (const link of hvelv.links.list({ limit: 25 })) {
  console.log(link.id, link.name);
}
```

Generate an API key under organization settings → Developers. Point the SDK at
a self-hosted deployment with `baseUrl`.

## Repository layout

| Path                                                    | What                                                            |
| ------------------------------------------------------- | --------------------------------------------------------------- |
| [`apps/web`](./apps/web)                                | Next.js App Router app: UI, API routes, viewer, server actions  |
| [`packages/ui`](./packages/ui)                          | Shared React component library (`@hvelv/ui`)                    |
| [`packages/db`](./packages/db)                          | Drizzle schema, migrations, and local Postgres tooling          |
| [`packages/env`](./packages/env)                        | Validated environment variables (`@t3-oss/env-core` + Zod)      |
| [`packages/shared`](./packages/shared)                  | Isomorphic helpers, API schemas, webhook verification           |
| [`packages/sdk`](./packages/sdk)                        | Official TypeScript SDK for the v1 API (generated from OpenAPI) |
| [`packages/stripe`](./packages/stripe)                  | Billing catalog, checkout, subscriptions, seats                 |
| [`packages/object-storage`](./packages/object-storage)  | S3-compatible storage client                                    |
| [`packages/emails`](./packages/emails)                  | Transactional email templates and presentational helpers        |
| [`packages/tinybird`](./packages/tinybird)              | Tinybird datasources and pipes for analytics (deployed by CI)   |
| `packages/typescript-config` / `packages/eslint-config` | Shared TS and lint presets                                      |
| [`scripts`](./scripts)                                  | Build, migration, and contract-check scripts                    |
| [`.github/workflows`](./.github/workflows)              | CI for typecheck, migrations, SDK, i18n, and Tinybird           |

### Stack

| Layer         | Libraries                                                                                                                                                                           |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App           | [TypeScript](https://www.typescriptlang.org/), [Next.js](https://nextjs.org/), [React](https://react.dev/), [Tailwind CSS](https://tailwindcss.com/), [Lingui](https://lingui.dev/) |
| Data          | [PostgreSQL](https://www.postgresql.org/), [Drizzle](https://orm.drizzle.team/), [Upstash Redis](https://upstash.com/), [Tinybird](https://www.tinybird.co/)                        |
| Auth & safety | [Better Auth](https://www.better-auth.com/) (passkeys, 2FA, OAuth), [Zod](https://zod.dev/)                                                                                         |
| Files & media | [Uppy](https://uppy.io/) (TUS uploads), S3 / Cloudflare R2, MuPDF, SheetJS                                                                                                          |
| Billing & ops | [Stripe](https://stripe.com/), [Trigger.dev](https://trigger.dev/), [Resend](https://resend.com/)                                                                                   |

Workspaces are orchestrated by [pnpm](https://pnpm.io/) and
[Turbo](https://turbo.build/repo). See [`AGENTS.md`](./AGENTS.md) for
feature-module conventions and the full repository map.

## Quality gates

Run these before opening a pull request:

```bash
pnpm typecheck    # tsc across all workspaces + scripts
pnpm lint         # ESLint (type-aware), zero warnings
pnpm knip         # unused files, exports, and dependencies
pnpm format:check # Prettier
pnpm build        # production build
```

Contract checks:

```bash
pnpm check:api-contract # Next routes ↔ OpenAPI ↔ endpoint permissions
pnpm openapi:check      # OpenAPI snapshot is up to date
```

Commits follow [Conventional Commits](https://www.conventionalcommits.org/)
(enforced by commitlint). [Lefthook](./lefthook.yml) formats, lints, and runs
i18n extraction on commit, and typechecks on push.

## Contributing &amp; support

Contributions are welcome — start with [`CONTRIBUTING.md`](./CONTRIBUTING.md)
and our [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md). For bug reports and
feature requests, see [`SUPPORT.md`](./SUPPORT.md). Report vulnerabilities
privately per [`SECURITY.md`](./SECURITY.md).

## License

Mostly [AGPL-3.0-only](./LICENSE), with a Section 7 Application Exception for
apps built on the published API/SDK. The official TypeScript SDK
([`@hvelv/sdk`](./packages/sdk)) is MIT-licensed; files whose first line is
`/* @license Enterprise */` (JavaScript/TypeScript) or `# @license Enterprise`
(Tinybird `.pipe` / `.datasource`) are commercially licensed.
