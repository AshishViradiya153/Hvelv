# Contributing

Thanks for your interest in contributing to Hvelv.

## Before You Start

- Be respectful and collaborative. See `CODE_OF_CONDUCT.md`.
- For non-trivial changes, open an issue first so maintainers can align on scope.
- Keep pull requests focused and small when possible.
- Never commit secrets, credentials, or private keys.

## Development Setup

Prerequisites:

- Node.js `24.x`
- `pnpm` (workspace uses `pnpm@10.34.6`)

Setup:

1. Fork and clone the repository
2. Install dependencies:

```bash
pnpm install
```

3. Copy env defaults and set the three required secrets in
   `apps/web/.env.local` (each at least 32 characters — env validation fails
   fast while they are empty). Database tooling reuses this file; a separate
   `packages/db/.env` is only needed to override the migration URL:

```bash
cp apps/web/.env.example apps/web/.env.local
openssl rand -base64 32   # BETTER_AUTH_SECRET
openssl rand -base64 32   # PASSWORD_SECRET
openssl rand -base64 32   # DATA_ENCRYPTION_KEY
```

4. If your change needs a database, start the embedded local Postgres in a
   separate terminal (no Docker required; it runs in the foreground until
   `Ctrl-C`):

```bash
pnpm db:up
```

Docker users can use `pnpm db:docker:up` instead. Apply the baseline with:

```bash
pnpm db:deploy
```

5. Run development:

```bash
pnpm dev
```

To wipe and rebuild the local database from the single baseline:

```bash
pnpm db:reset --yes
```

## Quality Checks

Run these before opening a PR:

```bash
pnpm typecheck   # tsc across workspaces
pnpm lint        # eslint, zero warnings allowed
pnpm knip        # unused exports/deps/files
pnpm format:check
pnpm build
```

## Licensing

- Commercial files start with `/* @license Enterprise */` (`# @license Enterprise`
  for Tinybird `.pipe`/`.datasource`); `pnpm check:licenses` enforces this.
- `@hvelv/sdk` is MIT-licensed; the rest is AGPL-3.0-only unless marked Enterprise.

## Comments

Keep comments short and meaningful in code and env files: one line for
non-obvious intent or config. No essays, restated code, or commented-out
values; put longer setup detail in docs.

## Branch and PR Flow

- `main` is the stable release branch; `development` is the integration branch.
- Branch from `development` per feature module using a descriptive name, for
  example `feat/auth-rate-limit` or `feat/datarooms-qa`.
- Keep one logical change per commit and per PR, scoped to its feature module.
- Push feature branches and open PRs into `development`.
- When the development integration is complete and verified, merge
  `development` into `main`.
- Rebase or merge `development` before requesting final review if your branch
  is stale.
- Resolve review comments with follow-up commits so discussion history stays
  clear.

## Commit Style

Use [Conventional Commits](https://www.conventionalcommits.org/) where practical.

Examples:

- `feat(web): add onboarding email preview`
- `fix(db): handle nullable domain status`
- `docs: update setup instructions`

## Pull Requests

Please include:

- Clear summary of what changed and why
- Linked issue(s), if applicable
- Screenshots or recordings for UI changes
- Notes on migrations, env vars, or rollout impact (if any)

PRs may be asked to split if they include unrelated changes.

## License

By contributing, you agree that your contributions are licensed under `LICENSE`,
`packages/sdk/LICENSE` (MIT), or the Enterprise marker on the file, as applicable.
