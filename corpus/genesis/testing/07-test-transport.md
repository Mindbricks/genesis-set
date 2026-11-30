# Testing the generated services, section 7: The test transport

One section page of `testing.md`. The card [`../testing.md`](../testing.md) holds the checklist
as steps and one line per rule (ids `GTS7.<k>` for this page); this page holds the full text.
Read it when a step or a rule of the card sends you here, once per run. "Section N" in the text
names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page next
to the card.

## 7. The test transport: driving what HTTP cannot reach

Four API kinds have no public caller: **kafka-only** (runs when a message lands on a topic),
**cron-only** (runs on a schedule; `0 4 1 * *` is a month), **internal-only**
(`controllers: ["internal"]`, reachable only from inside the service) and **machine-only**
(`requiredCallerKind: "machine"` answers `403 M2M_CALLER_REQUIRED` to every session, super-admin
included). Every generated nodejs service mounts a drive surface for them under its own prefix,
for example `/<service>-api/admin/test-transport`.

**When it is open.** Only on an explicit non-production slot: `CONFIG_ENV` and `SERVICE_CONFIG`
both set, both non-production and agreeing (every generated `Dockerfile.<slot>` sets both), and
`MB_TEST_TRANSPORT` unset. Anything else answers `TEST_TRANSPORT_DISABLED`: production, or a plain
`npm start` with no `SERVICE_CONFIG` (the loader then falls back to `.test.env`), so set it yourself
for a local run. A non-empty `MB_TEST_TRANSPORT` switches the surface off outright.
That means a stage deployment is open too: set `MB_TEST_TRANSPORT=off` there if the surface must
not be reachable. Every caller that is not super-admin gets `TEST_TRANSPORT_FORBIDDEN`, so the
suite calls it with `ctx.superAdmin()`.

| Route | What it does |
|---|---|
| `GET /admin/test-transport` | census: declared and subscribed kafka topics, every cron job (with `registrationFailed`), the internal-call API names. A cron entry's `kind` is `controller` (a Business API cron controller) or `cronJob` (a `services[].cronJobs` library function, with `enabled`). Read it instead of guessing a name |
| `POST /admin/test-transport/kafka/publish` `{ topic, data, type?, old?, tenantCodename?, tenantId? }` | publishes through the service's own publisher (topic scope, envelope, scrub), so the consumer sees what production hands it. Call it on the service that OWNS the consumer: a topic outside its census is `400 TEST_TRANSPORT_TOPIC_NOT_CONSUMED`; a dropped publish is `503 TEST_TRANSPORT_PUBLISH_DROPPED`. `subscribed: false` means delivered but nobody listens. On a multi-tenant project the event goes out in the root tenant unless you name the tenant; unknown codename is `404 TEST_TRANSPORT_TENANT_NOT_FOUND` |
| `POST /admin/test-transport/crons/:name/run-now` `{ inputData? }` | runs the job once and waits. `ran: true` is the transport's verdict. For a controller assert on `outcome.httpStatus` / `outcome.output`, because a sweep that refused (400) also "ran"; a handler that threw reports `outcome.httpStatus: 500`. For a `cronJob` the run is the job runner's own manual run (recorded in `sys_cronJobRun`, a disabled job included, the once rule kept): `outcome.outcome` is `succeeded`, `failed` (with `outcome.error`) or `timed_out`, and a run the runner skipped is `ran: false` with `outcome.reason` (`alreadySucceeded`, `inProgress`, `storeUnavailable`, ...). A cron job takes no `inputData` (`400 TEST_TRANSPORT_CRON_INPUT_UNSUPPORTED`) |
| `POST /admin/test-transport/internal/:apiName` `{ params? }` | invokes the internal-call API through the same registry a designer script uses. `invoked: true` is the transport's verdict; the API's own is `outcome.failed` / `outcome.httpStatus` / `outcome.errorCode` |
| `POST /admin/test-transport/machine-token` `{ targetService?, ttlSeconds?, tenantCodename?, tenantId? }` | mints a service-signed token (default 120 s, ceiling 300 s; a longer one is refused with `TEST_TRANSPORT_TTL_TOO_LONG`, never clamped). Send it as `x-m2m-token` to the machine-only API. On a multi-tenant project name the tenant the call acts in (`tenantCodename`, `tenantId` or the tenant header, checked like the publish door): it is signed as the `callerTenantId` claim, the callee runs in that tenant (`this.callerTenantId`), and the answer echoes `callerTenantId`; without one a tenant-level api answers `403 M2M_TENANT_REQUIRED` unless the call carries the tenant header. It verifies only on the slot that minted it, so mint and call on the same deployment. For a `targetService` other than the minting service, the mint first asks the target's own JWKS document for its current language (`GET <target address>/.well-known/jwks/services/<PROJECT_ID>/<target>`, member `mbLanguage`, at the `SERVICE_<NAME>_URL` / `AUTH_SERVICE_URL` the minting service has for it, no cache, 3 s). A target in a language whose verifier does not check that binding, a target that does not answer, a document without `mbLanguage` (a hand-made key host serving only `{ keys }`), and a peer whose key is pinned (`SERVICE_<NAME>_PUBLIC_KEY_PEM`) all answer `422 TEST_TRANSPORT_TARGET_UNVERIFIED`; `extra.targetLanguage` says which (`unknown` when nothing answered). A rust peer does not publish that document yet, so on a self-hosted build a mint for a rust peer is refused until it does |

Other refusals: `TEST_TRANSPORT_LOGIN_REQUIRED` (no session), `TEST_TRANSPORT_CRON_UNKNOWN`,
`TEST_TRANSPORT_CRON_AMBIGUOUS` (409: a controller and a cron job share the name; rename one),
`TEST_TRANSPORT_NO_SCHEDULER` (the service has neither), `TEST_TRANSPORT_API_UNKNOWN`. The minting service is the issuer, so
minting on a service the callee's `allowedM2MClients` does not list is how `M2M_CLIENT_NOT_ALLOWED`
is produced.

A kafka- or cron-driven case asserts on the EFFECT (the row the consumer wrote, the state the sweep
moved), polled a handful of times like the order in section 6. The publish or run-now answer only
says the drive happened.

**Auth's `mintSessionForUser`.** It is a trusted proxy-login route: it answers `403
errMsg_UntrustedProxyLoginCaller` to every user session, super-admin included, because it wants a
verified `x-m2m-token`. That is not a reason to skip it: mint a token on auth itself
(`POST <auth base>/admin/test-transport/machine-token` as super-admin, body `{}`), then call
`POST <auth base>/mintsessionforuser` with `x-m2m-token` and `{ userId, reason }`. Cases to write:
the `200` whose `body.userId` is the requested user, plus a `/currentuser` read on the returned
`accessToken` naming the same user; a `404` for an unknown `userId`; the `403` for a plain user
session (that negative is the contract); a `401` with no credential. If the deployment sets
`PROXY_SESSION_TRUSTED_SERVICES` to a list without `auth`, or auth is built in a language the mint
refuses, throw `SkipError('ENVIRONMENT: ...')` from the live response.

**Steering the decision mock.** A decision provider with no key (or the `mock` brand) answers from
a hash; `GET /<service>-api/v1/decisions/mock-status` says which providers are on it. To drive every
branch of an `objectModeration` flow (one `choice` question named `verdict` over `accept`, `reject`,
`review`), put a directive in any text field of the content the decision reads:

    [[mock-decision verdict=reject]]
    [[mock-decision verdict=accept@0.6]]   (low confidence, below the threshold: routes to review)
    [[mock-decision *=no]]                  (every question; other decision kinds)

Question names and legal values come from the blueprint's decision questions. A value the question
cannot take is refused with `MOCK_DECISION_DIRECTIVE_INVALID`, never silently replaced. Directives
are inert on production and on the real providers.

**A failed fiscal document.** The fiscal `mock` provider takes `configuration.behavior` in the
blueprint (a suite cannot pick it per document): `accept` (default), `reject`, `pending`, `fail`
(the first submit the service process serves throws, every later one accepts; a restart re-arms
it) and `failAlways`. A `failed` document is reachable no other way.
