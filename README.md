<p align="center">
  <a href="https://www.hvelv.io">
    <img src="./apps/web/public/logo-icon-black-444.svg" width="96" alt="Hvelv logo" />
  </a>
</p>

<h1 align="center">Hvelv</h1>

<p align="center">Secure document sharing and virtual data rooms, open source.</p>

<p align="center">
  <a href="https://www.hvelv.io">Website</a>
  · <a href="https://cal.com/ashish-from-hvelv/30min">Book a call</a>
  · <a href="#quick-start">Quick start</a>
  · <a href="#api--sdk">API &amp; SDK</a>
  · <a href="#good-first-issues">Good first issues</a>
  · <a href="./CONTRIBUTING.md">Contribute</a>
  · <a href="https://x.com/hvelv_io">X</a>
</p>

<table>
  <tr>
    <td align="center" width="50%" valign="top">
      <a href="https://www.hvelv.io">
        <img src="./apps/web/public/hvelv-dataroom.png" width="580" alt="Hvelv data room" />
      </a>
    </td>
    <td align="center" width="50%" valign="top">
      <a href="https://www.hvelv.io">
        <img src="./apps/web/public/dataroom-viewer.png" width="580" alt="Hvelv data room viewer" />
      </a>
    </td>
  </tr>
</table>

# Why Hvelv

Hvelv is an open-source alternative to DocSend-style document sharing for teams
sharing sensitive material with investors, customers, and partners.

Share a document or an entire data room as a link, control who can view or
download it, require an agreement before access, and see how recipients engage
with every page — all from one workspace.

Use the hosted cloud at [hvelv.io](https://www.hvelv.io), or self-host the full
stack under AGPL-3.0.

# Features

- **Secure links** — password and email verification, expiring links,
  allow/deny lists, custom domains, branded presets, and download controls.
- **Data rooms** — nested folders, groups and permissions, Q&amp;A, tasks,
  comments, audit logs, index files, and room duplication or transfer.
- **Document delivery** — multipart presigned uploads, version history,
  in-browser previews for PDFs, sheets, and media, watermarks, and screenshot
  protection.
- **Agreements** — click-to-accept NDAs and other gating before a viewer opens
  a link.
- **Engagement analytics** — page-level views, time on page, playback
  drop-off, visit exports, and viewer dashboards backed by Tinybird.
- **Sharing &amp; organization** — contacts, invitations, file requests, tags,
  custom roles, and API keys.
- **Developer platform** — v1 REST API, generated
  [TypeScript SDK](./packages/sdk/README.md), scoped API keys, cursor
  pagination, idempotency keys, and Standard Webhooks.
- **Teams &amp; billing** — passkeys, 2FA, social sign-in, Stripe plans with
  seats and trials, optional private S3 storage, and 28 Lingui locales.

# Quick start

Prerequisites: [Node.js 24](https://nodejs.org/) (`nvm use`) and
[pnpm 10](https://pnpm.io/) (`corepack enable`).

1. Install dependencies and create your local env file:

   ```bash
   pnpm install
   cp apps/web/.env.example apps/web/.env.local
   ```

2. Set the required secrets in `apps/web/.env.local`. Each encryption secret
   must be at least 32 characters. `STRIPE_SECRET_KEY` must be a Stripe **test**
   key (`sk_test_…` or restricted `rk_test_…`): organization access is driven
   by Stripe entitlements, so leaving it unset denies access to every
   organization.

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

The app is at [http://localhost:3000](http://localhost:3000); development mail
is printed to the terminal. Optional integrations (S3/R2, Resend, Tinybird,
Trigger.dev, Gotenberg) are documented in
[`apps/web/.env.example`](./apps/web/.env.example). Database tooling reuses
`apps/web/.env.local`; a separate
[`packages/db/.env`](./packages/db/.env.example) is only needed to override
the migration URL. Run `pnpm db:reset --yes` to wipe and rebuild the local
database from the baseline.

# API &amp; SDK

The v1 API contract lives in
[`packages/sdk/openapi.json`](./packages/sdk/openapi.json). The generated
[`@hvelv/sdk`](./packages/sdk/README.md) is published for TypeScript and
Node.js 22.12+:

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

# Stack

- [TypeScript](https://www.typescriptlang.org/),
  [Next.js](https://nextjs.org/), [React](https://react.dev/),
  [Tailwind CSS](https://tailwindcss.com/), [Lingui](https://lingui.dev/)
- [PostgreSQL](https://www.postgresql.org/),
  [Drizzle](https://orm.drizzle.team/), [Upstash Redis](https://upstash.com/),
  [Tinybird](https://www.tinybird.co/)
- [Better Auth](https://www.better-auth.com/) (passkeys, 2FA, OAuth),
  [Zod](https://zod.dev/)
- [Uppy](https://uppy.io/) (TUS uploads), S3 / Cloudflare R2, MuPDF, SheetJS
- [Stripe](https://stripe.com/), [Trigger.dev](https://trigger.dev/),
  [Resend](https://resend.com/)

Workspaces are orchestrated by [pnpm](https://pnpm.io/) and
[Turbo](https://turbo.build/repo). See [`AGENTS.md`](./AGENTS.md) for the
feature-module conventions and full repository map.

# Quality gates

Run these before opening a pull request:

```bash
pnpm typecheck    # tsc across all workspaces + scripts
pnpm lint         # ESLint (type-aware), zero warnings
pnpm knip         # unused files, exports, and dependencies
pnpm format:check # Prettier
pnpm build        # production build

pnpm check:api-contract # Next routes ↔ OpenAPI ↔ endpoint permissions
pnpm openapi:check      # OpenAPI snapshot is up to date
```

Commits follow [Conventional Commits](https://www.conventionalcommits.org/)
(enforced by commitlint). [Lefthook](./lefthook.yml) formats, lints, and runs
i18n extraction on commit, and typechecks on push.

# Good first issues

Looking for a place to start? Pick an issue labeled
[`good first issue`](https://github.com/AshishViradiya153/Hvelv/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22),
then follow [`CONTRIBUTING.md`](./CONTRIBUTING.md) for local setup, quality
checks, and the PR flow. New issues and ideas are always welcome in
[GitHub Issues](https://github.com/AshishViradiya153/Hvelv/issues).

# Contributors

Thanks to everyone who helps build Hvelv.

<p align="center">
  <a href="https://github.com/AshishViradiya153/Hvelv/graphs/contributors">
    <img src="https://contrib.rocks/image?repo=AshishViradiya153/Hvelv" alt="Hvelv contributors" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/AshishViradiya153/Hvelv/graphs/contributors">View all contributors</a>
  · <a href="./CONTRIBUTING.md">Become a contributor</a>
</p>

# License

Mostly [AGPL-3.0-only](./LICENSE), with a Section 7 Application Exception for
apps built on the published API/SDK. The official TypeScript SDK
([`@hvelv/sdk`](./packages/sdk)) is MIT-licensed; files marked
`/* @license Enterprise */` or `# @license Enterprise` are commercially
licensed. See [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md),
[`SECURITY.md`](./SECURITY.md), and [`SUPPORT.md`](./SUPPORT.md).
