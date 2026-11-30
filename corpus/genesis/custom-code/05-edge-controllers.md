# Extending the generated code: custom code, section 5: Edge controllers

One section page of `custom-code.md`. The card [`../custom-code.md`](../custom-code.md) holds
the central rules and one line per rule (ids `GCC5.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

## Edge controllers

Two blueprint pieces that reference each other by name: an entry in `services.edgeControllers[]`
and an `edgeFunctions[]` module. `edgeControllerOptions.functionName` must equal the module's
`moduleName`. The compiler emits an adapter that authenticates, builds the context and calls your
function.

### Triggers

| Block | Fields | Generated |
|---|---|---|
| `edgeRestSettings` | `restEnabled`, `method`, `path` | a REST route |
| `edgeKafkaSettings` | `kafkaEnabled`, `requestTopic`, `responseTopic?` | a Kafka consumer; the return value goes to `responseTopic` |
| `edgeCronSettings` | `cronEnabled`, `cronExpression` | nothing: no generator schedules it |

`cronEnabled: true` draws the warning `EDGE_CRON_NOT_SCHEDULED` and the function is never called by
a clock. For scheduled work use a service cron job (`Service.cronJobs[]`), a cron-triggered
Business API, or an external scheduler that calls the REST route.

### Where the route lives

`edgeRestSettings.path` is relative to the edge sub-router. The mount prefix is `/edge`, so
`/generate-invoice` is served at `/edge/generate-invoice`. Never write the prefix into `path`
(`/edge/x` would be served at `/edge/edge/x`). A deployment can change the prefix with the env var
`EDGE_MOUNT_PATH` (unset or blank is `/edge`; `/` mounts at the root). The declared paths never
change. Edge routes stay out of the `/v1` business API routes.

### Kafka consumer group

A Kafka edge controller consumes in the group `<SERVICE_CODENAME>-edge-<functionName>`: keyed by
the function, not the topic. Two functions on the same `requestTopic` both receive every message
and each publishes its own response. If you want one handler, use one edge controller and branch
inside it. `requestTopic` defaults to `<functionName>-requests`. Replicas of the same function share
the partitions.

### The handler context

One async export that receives one normalized context, not an Express request:

| Field | Meaning |
|---|---|
| `body` | REST: `{ ...req.body, ...req.query }`; Kafka: the payload |
| `headers` | request headers (REST); `{}` on Kafka |
| `session` | REST: the user session, or `null` on a public or service-token-only route; Kafka: the identity the event arrived with, or `null` |
| `isM2M`, `m2mIssuer` | true only for a verified, admitted service token, and the issuing service name from the token; always false on Kafka |
| `requestId` | the correlation id, never empty (a fresh UUID when none came in) |
| `service`, `function` | for logging |

### Return contract

- A plain value is sent as JSON with HTTP 200, even an object that has a `status` member (it is
  just a JSON field).
- A response envelope `{ status, headers?, body? }` is honoured when a numeric `status` comes with a
  `body` and/or an object `headers`. A `Buffer` or string `body` is sent raw (images, CSV, PDF);
  anything else is JSON. A bare `{ status: 200, ... }` stays a JSON body.
- To refuse, throw an error with a numeric `.status`; the adapter answers `application/problem+json`
  with that code (500 by default).
- On a Kafka controller with a `responseTopic`, a plain return is published as is and an envelope
  publishes its `body`. An envelope with `status >= 400` is a refusal: it is logged as
  `EdgeKafkaMessageRejected` and never published, and the offset commits. Without a `responseTopic`
  the return value is ignored.

### Auth

The adapter enforces auth before your function runs:

| `loginRequired` | `M2MAllowed` | Mode | Needs | Refusal |
|---|---|---|---|---|
| true | false | session | a user session | 401 `SESSION_REQUIRED` |
| false | true | m2m | a verified, admitted service token | 401 `M2M_TOKEN_REQUIRED`, 403 `M2M_CLIENT_NOT_ALLOWED` |
| true | true | both | a session or a service token | 401 `SESSION_REQUIRED`, 403 `M2M_CLIENT_NOT_ALLOWED` |
| false | false | public | nothing | none |

The credential is the `x-m2m-token` header (an `Authorization: Bearer` token is tried only when
`x-m2m-token` is absent, and only if it verifies as a service token). Verified means an EdDSA
service JWT from a service of this project, signed by that service's key and addressed to this
service. Admitted means it passes `serviceOptions.allowedM2MClients` / `blockedM2MClients`. Kafka
has no per-message check. A webhook with a provider signature is a public (or M2M) route that
verifies `ctx.headers[...]` itself and throws a `.status = 401` error on a bad signature.

### Other languages

- Library and edge bodies are never bridged. Without a native body there is a warning and a stub
  that fails at runtime.
- .NET: `moduleBody.csharp`, a global static PascalCase class with
  `Task<Dictionary<string, object?>> Invoke(IDictionary<string, object?> ctx)`. For typed `LIB`
  forwarders a leading comment `// @mindbricks-lib-invoke {"returnType":...,"parameters":[...]}` declares each
  `Invoke` overload (bad metadata is `DOTNET_LIB_INVOKE_METADATA_INVALID`; missing metadata is the warning
  `DOTNET_LIB_INVOKE_METADATA_MISSING`). Call `global::LIB.echo(...)`; `API.getOrder(input)` returns a
  `Task`.
- Java: `moduleBody.java`; static `API` and `LIB` in the service's `lib` package;
  `API.<name>(params)`. An API name outside the membership is `JAVA_NATIVE_API_UNBOUND`.
- Rust: `moduleBody.rust`. A function is `src/lib_layer/<snake_name>.rs`; an edge function is
  `src/edge_functions/<snake_name>.rs` with
  `pub async fn handle(ctx: Value, pool: Arc<PgPool>) -> Result<Value, EdgeError>`. There is no
  `LIB` or `API` identifier: use `crate::lib_layer::<snake_name>(...)` and
  `crate::api::<snake_name>(params, session).await` (`crate::api::blocking::...` in a synchronous
  body). Errors `RUST_INTERNAL_API_UNBOUND`, `RUST_INTERNAL_API_VALUE_UNSUPPORTED`,
  `RUST_NATIVE_API_UNBOUND`. Rust edge routes exist for PostgreSQL only. A binary body is a base64 string
  with `"bodyEncoding": "base64"` (`EDGE_BODY_ENCODING_INVALID`, `EDGE_BODY_BASE64_INVALID`).
- Python: `moduleBody.python`. A function is `src/<package>/lib/functions/<moduleName>.py` and must define a
  top-level function named `<moduleName>`; an edge function is `src/<package>/lib/edge/<moduleName>.py`
  with `handler(ctx)`. `API` and `LIB` are bare names. `await API.<apiName>(params)`; there is no
  session argument. A wrong name raises an error naming `INTERNAL_API_NOT_REGISTERED`.
- Go: the edge REST route is mounted with auth and answers `501 EDGE_FN_UNSUPPORTED`; its Kafka edge
  transport is absent.
- Payment lifecycle hooks are not lowered on Rust or Python (`PAYMENT_LIFECYCLE_HOOK_NOT_LOWERED`),
  so an `API` call in a hook does not run there.
- When converting an existing nodejs blueprint, keep the original `ts`/`js` bodies, add the native
  body, check each missing-body warning, and test the real route. A build that succeeds is not proof
  of behaviour.
