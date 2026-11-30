# The Genesis Compiler API, section 9: The REST surface

One section page of `compiler-api.md`. The card [`../compiler-api.md`](../compiler-api.md) holds
the call order and one line per rule (ids `GCA9.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

## 9. The REST surface

Every path is below `{apiBase}/genesis/compiler/v1`, with `Authorization: Bearer <key>` and JSON
bodies. The tools are thin wrappers over these calls:

| Call | Body or query |
|---|---|
| `POST /validate` | `{ "blueprint": { "inline": {...} }, "language"?, "services"?, "previous"? }` |
| `POST /validate/service` | `{ "serviceName", "blueprint": { "inline": {...} } \| { "fragment": {...}, "root"?: { "projectSettings"?, "authentication"? } }, "previous"? }`; `previous` is an earlier answer (or `{ "blueprintHash"?, "errors"?, "warnings"?, "notChecked"? }`, the findings as answered; a 422 of `/validate` is read from its `error.details`) and makes it a delta answer (4.2) |
| `POST /builds` | header `Idempotency-Key`; `{ "blueprint": {...}, "services": [...], "target"?: { "provider", "namespace", "baseBranch"? }, "push"?: "direct", "dryRun"?, "deployTargets"?, "language"? }` (several services in one build are allowed; without a target `dryRun: true` is required) |
| `GET /builds/:id` | the build with every service row |
| `POST /builds/:id/cancel` | stops a running build; services not started are cancelled; a finished build answers `409 GENESIS_BUILD_FINISHED` |
| `GET /jobs/:jobId` | one service build |
| `GET /builds` | the filters of 4.6 as the query |
| `GET /design-systems` | the catalog: `{ designSystems: [{ slug, name, tagline, theme, summary, similarBrands, colors, bytes }], count, catalogVersion }` |
| `GET /jobs/:jobId/archive` | `{ archive: { url, auth: "none" \| "bearer", expiresAt, archiveExpiresAt, sha256, bytes, format: "tar.gz", root } }`; `403 GENESIS_DELIVERY_NOT_ENABLED`, `409 GENESIS_ARCHIVE_NOT_AVAILABLE`, `410 GENESIS_ARCHIVE_EXPIRED` |
| `GET /design-systems/:slug` | `{ designSystem: { ...the row, markdown } }`; an unknown slug answers `404 GENESIS_DESIGN_SYSTEM_NOT_FOUND` |
| `POST /diagrams` | `{ "blueprint": { "inline": {...} }, "language"? }` -> `{ diagrams: <the genesis-diagrams/1 set of 4.7> }`; no charge, its own per-minute limit; nothing is kept on the server |
