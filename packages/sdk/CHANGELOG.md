# Changelog

## 0.1.0

- Initial TypeScript SDK for the Hvelv v1 API.
- Generated resource namespaces for every API-key OpenAPI operation.
- Cursor pagination with async iteration in both traversal directions.
- Typed errors, retries with `Retry-After`, and automatic idempotency keys.
- Presigned upload helpers for bytes and forward-only streams.
- Standard Webhooks verification.
- Format-aware export overloads (`csv` → `string`, `xlsx` → `Uint8Array`).
- Domain model aliases and a generated operation manifest.
- Node 22+ runtime with a Node 22/24 CI matrix.
