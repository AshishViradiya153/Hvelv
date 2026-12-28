# Tinybird workspace (source of truth)

All analytics datasources and pipes live here and deploy from CI. **Never deploy
by hand from a developer machine** — a merge to `main` that touches this
directory is the deployment.

The app writes events with the `hvelv_ingest` token and reads pipes with the
`hvelv_read` token; leaving both blank disables analytics (self-hosted mode).

## Layout

- `datasources/*.datasource` — append / ReplacingMergeTree sources and the
  `*_by_*` projections materialized views read from.
- `pipes/*.pipe` — endpoint pipes (read via `hvelv_read`) and `*_mv`
  materialized-view pipes. Pipe SQL is the analytics contract: every
  endpoint pipe pins `organizationId = {{ String(..., required=True) }}`.
- TypeScript bindings (params + response schemas) live in
  `apps/web/src/lib/tinybird/pipes/{documents,datarooms,viewers}.ts`. Changing
  a pipe's params or output columns requires changing its binding in the
  same PR — the binding validates rows at runtime and fails loud on drift.

## Deployment

`.github/workflows/tinybird.yml`:

1. **PR / push** — `verify` job runs `tb fmt --dry-run` on every file
   (syntax check only; `--diff`/`fmt --yes` strips `# @license Enterprise`
   headers, so don't use them here).
2. **Push to `main`** (paths: this directory) — `deploy` job runs
   `tb --cloud deployment create --check` (validates against the live
   workspace), then `tb --cloud deployment create --wait --auto`
   (waits for completion and promotes to Live). Without `--wait --auto`
   the deployment stays in staging while CI exits green.

Rollback = revert the offending commit on `main`; the deploy job
re-applies the previous definitions.

Emergency manual deploy (CI broken only), from this directory:

```bash
TB_TOKEN=... TB_HOST=... tb --cloud deployment create --wait --auto
```

## Credentials

| Token           | Scope                | Where it lives                                                       |
| --------------- | -------------------- | -------------------------------------------------------------------- |
| `hvelv_read`    | pipe READ            | Vercel Production env `TINYBIRD_READ_TOKEN`                          |
| `hvelv_ingest`  | datasource APPEND    | Vercel Production env `TINYBIRD_INGEST_TOKEN`                        |
| workspace admin | deploy / token admin | **CI secret `TINYBIRD_TOKEN` only** (+ `vars.TINYBIRD_API_URL` host) |

- `TINYBIRD_API_URL` is a GitHub Actions **variable** (`vars`, not a
  secret); CI fails fast if either `TINYBIRD_TOKEN` or
  `vars.TINYBIRD_API_URL` is missing on `main`. Set the same region host
  with the two scoped tokens in Vercel **Production only** — leaving
  Preview/Development unset disables analytics there so preview traffic
  can't pollute production data.
- The admin token never goes in the app runtime environment and never in
  a file inside this repo or on a shared volume. For local `tb` work use
  `TB_TOKEN` in your shell environment (or a `~/.tinyb` in your home
  directory, never `packages/tinybird/.tinyb`).
- Rotate scoped tokens every 90 days or on exposure
  (`tb --cloud token refresh <id> --yes`, then update the Vercel env).
- `requirements.txt` pins `tinybird==5.0.4` (requires Python >=3.11; CI
  uses 3.12). Deploy Tinybird resources before enabling the app tokens,
  and for schema/type changes merge the Tinybird PR and wait for Live
  before deploying the app PR.

## Workspaces: staging vs production

Currently a **single workspace** is targeted (`vars.TINYBIRD_API_URL`).

**Recommendation for launch:** keep the single workspace and rely on
`tb fmt --dry-run` on PRs plus `deployment create --check` on merge as the
safety net. Splitting staging/prod requires separate ingestion routing too —
a staging workspace with no production events would show empty dashboards —
so only split when staging actually needs independent event data. If you do
split, give the deploy job a GitHub Environment per workspace with its own
`TINYBIRD_TOKEN` / `TINYBIRD_API_URL` and make the choice explicit in CI.

## Changing a pipe

1. Edit the `.pipe`; keep typed params, `required=True` tenant pin, and
   `{% if defined(...) %}` guards for optional filters.
2. Update the TS binding (params + `data` schema) in the same PR.
3. Compare `rows_read` in the response stats — aggregate in SQL, never
   fetch per-view rows just to average them in JS.
4. Merge to `main`; watch the deploy job. A failed `--check` step means
   repo and workspace have drifted — fix forward on `main`, don't push
   by hand.

No datasource TTL by product decision — retention, erasure, and privacy
handling are governed by the application, not by automatic expiry here.
