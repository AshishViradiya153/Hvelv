## Summary

What changed and why. Keep PRs scoped to one logical change.

## Related issue

Closes #

## Type of change

- [ ] Bug fix
- [ ] New feature
- [ ] Refactor / tooling
- [ ] Documentation
- [ ] Security fix

## Quality checks

- [ ] `pnpm typecheck`
- [ ] `pnpm lint`
- [ ] `pnpm knip`
- [ ] `pnpm format:check`
- [ ] `pnpm build`
- [ ] `pnpm check:api-contract` and `pnpm openapi:check` (API/OpenAPI changes)
- [ ] `pnpm --filter @hvelv/sdk run prepublishOnly` (SDK changes)
- [ ] `pnpm check:licenses` (if adding files)
- [ ] Lingui catalogs extracted; every user-facing string wrapped in `<Trans>`/`t\`...\``
- [ ] No secrets, tokens, or `.env` files committed

## Rollout notes

Migrations, env vars, webhook/Stripe/Tinybird changes, or deployment impact.
Tinybird pipe changes must include the matching TS binding in
`apps/web/src/lib/tinybird/pipes/`.
