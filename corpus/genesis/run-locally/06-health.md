# Running and debugging the generated services locally, section 6: Health

One section page of `run-locally.md`. The card [`../run-locally.md`](../run-locally.md) holds
the start sequence and one line per rule (ids `GRL6.<k>` for this page); this page holds the
full text. Read it when a step or a rule of the card sends you here, once per run. "Section N"
in the text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis
page next to the card.

## 6. Health: alive is not ready

`GET http://localhost:<port>/health` answers 200 `{"status":"ok"}` as soon as the port is bound, and
in every boot state. That is liveness only. Read the whole body:

| Field | Meaning |
|---|---|
| `readiness.ready` | `false` until the boot chain finished |
| `readiness.schema` | the schema step outcome; `ready:false` with a failed schema means every request that touches a missing table fails |
| `boot.state` | `starting`, `ready` or `degraded` |
| `boot.bootErrors[]` | `step`, `code`, `critical`, `retryable`, `attempts`, `lastAttemptAt`, `nextRetryAt` |

- Nothing is "running" until `boot.state` is `ready` and `readiness.ready` is `true`.
- While starting, every other route answers `503 SERVICE_STARTING`. When a critical step fails,
  every other route answers `503 SERVICE_DEGRADED` with a `requestId` and `Retry-After`, and the
  body does not name the cause. The cause is in `/health` (`code`) and in the service log.
- The service never exits on a boot error. It logs and keeps answering. Do not wait for a crash.
- Public codes: `DB_UNREACHABLE`, `DB_AUTH_FAILED`, `SCHEMA_FAILED`, `CONFIG_ENV_INVALID`,
  `CONFIG_INVALID`, `IDENTITY_KEY_MISSING`, `PORT_IN_USE`, `BUILD_INCOMPLETE`,
  `DEPENDENCY_UNSUPPORTED`, `STEP_FAILED`.
- `SchemaBootstrapFailed` and `ModelSyncFailed` in the log mean the schema did not materialise
  (for example a permission or missing-table fault). Waiting or restarting does not fix it: fix the
  database or the design, then rebuild.
- A pending migration, an absent optional Elasticsearch or Kafka, never make `ready` false.
- Do not probe business endpoints to "verify" the boot. They need auth, bodies and fixtures, and
  answer 401/403/400/404 for reasons that teach nothing. Use the health body, then the test suite.

Boot verdicts by dependency (nodejs):

| Step | Failure | Verdict | Retried |
|---|---|---|---|
| `postgres`, `mongodb` | refused or timed out | critical `DB_UNREACHABLE` | yes, background |
| `postgres`, `mongodb` | credential refused | critical `DB_AUTH_FAILED` | yes |
| `mongodb` | malformed `MONGO_URL` | critical `CONFIG_INVALID` | no |
| `migrations` | lock or schema step failed | critical `SCHEMA_FAILED` | yes |
| `service-identity` | no `SERVICE_KID` / `SERVICE_PRIVATE_KEY_PEM` on a login-minting service | critical `IDENTITY_KEY_MISSING` | no |
| `models` | a model definition throws | critical `STEP_FAILED` | no (a generated-code defect: report it) |
| `redis` | unreachable after its attempts | optional; runs without cache | no |
| `elastic`, `kafka` | unreachable | optional; heals on its own | yes |
| `elastic` | endpoint is not Elasticsearch | optional `DEPENDENCY_UNSUPPORTED`; reads answer `503 ELASTIC_UNAVAILABLE` | no |

`/admin/health` carries the full, redacted detail but is gated; use the log if you cannot reach it.

A Genesis build has no admin console and no admin-only operation routes: no `/admin` page, no
`/admin/bootsummary`, no log or elastic-log reads over HTTP, no search-index resync, no big-load
run trigger and no super-admin password reset. Those routes need a grant from the Mindbricks
platform, which a Genesis build does not use. Do these jobs on your own infrastructure: read the
service log, restart or redeploy to re-run the boot repair of the search index, run schema
changes as migrations on your database, and reset a lost super-admin password in the auth
service's database.
