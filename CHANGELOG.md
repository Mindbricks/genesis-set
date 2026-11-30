# Changelog

The package follows semantic versioning. Each release names the mind-set range it needs
(`dependencies["@mindbricks/mind-set"]` in `package.json`).

## 0.12.0 (pre-release)

- **Needs mind-set 0.4.0** (`^0.4.0`): every skill cites mind-set's core rules by id
  (`guides/core-rules.md`, `CR1` to `CR22`), which mind-set 0.4.0 introduces.
- **Four corpus pages are cards** (#9736). `genesis/compiler-api.md`, `testing.md`,
  `run-locally.md` and `custom-code.md` keep their names and now hold the steps and every rule as
  an id with one line (`GCA`, `GTS`, `GRL`, `GCC` + section + number), at most 8 KB each; the
  full text of each section moved word for word to a page of its own in the folder of the same
  name (`genesis/compiler-api/04a-validate-tools.md`, ...). Read the card once and open a page
  only when a rule needs its detail. What the compiler-api, run-and-test and generated-code
  skills load up front (the skill and its cards) drops from about 13k / 20k / 11k tokens to
  about 3.5k / 5k / 2.5k.
- **Additions follow the mind-set cards** (#9737). mind-set 0.4.0 splits its module procedures
  and the payment and subscription howtos into a card and section pages, so their Genesis
  additions moved with the steps they change: `genesis/procedures/auth-blueprint/05-validate-gate.md`,
  `notifications-blueprint/03-write-validate-ux.md`, `bff-blueprint/03-write-ux-validate.md`,
  `agent-hub-blueprint/04-write-ux-validate.md`, `howto-payment-flow/09-validate-verify-report.md`
  and `howto-subscription/05-renewal-verify-report.md` (the payment and subscription ladders);
  `howto-payment-flow.md` and `howto-subscription.md` keep the additions to the cards' own steps.
- **Shorter skills.** Every skill body says what it is for, its steps, the documents it loads
  (the card first) and when it is done, and cites the card and core-rule ids instead of restating
  the rules; the compiler-api skill no longer carries its own copy of the compile procedure.

## 0.11.0 (pre-release)

- **Needs mind-set 0.3.0** (`^0.3.0`): the custom-code page and the generated-code skill link to
  the section pages of mind-set's authoring procedure (`procedures/blueprint-authoring/08-library-functions.md`),
  which mind-set 0.3.0 introduces.
- **A service fragment is checked with its context.** `genesis_validateService` takes `rootPath`
  (a JSON file; only its `projectSettings` and `authentication` are sent, the whole blueprint will
  do) next to `fragmentPath`: what the root supplies is judged (roles, auth user properties, the
  providers and their generated APIs); what a fragment cannot see answers `notChecked` with a
  reason instead of a false error, except a self-prefixed object miss and an `API.<name>` miss with
  a suggestion, which stay errors (#9677).
- **Delta answers.** Both validate tools take `previousBlueprintHash`: the answer lists only the
  new findings plus `delta { totals, unchanged, resolved }`; the session folds it back into the full
  set, and a hash it has not answered gives the full answer with `deltaNote` (#9681).
- **The corpus follows the compiler.** Every validate, build and job answer names `openapplVersion`;
  when the local mind-set corpus is older, the first answer of a session carries `corpusWarning`,
  and `mindset doctor` reports it (#9676).
- **Validation through a rights outage.** During a rights or Redis outage a validate call of the
  same caller and credential is served from its recent positive access answer (at most
  `GENESIS_VALIDATE_ACCESS_GRACE_SECONDS`, default 900 s) and says so in `accessCheck`; builds and
  diagrams still refuse (#9689).
- **Native run environment in `run-locally.md`.** A native service starts with `TZ=UTC`; the page
  names the Elasticsearch major the generated services need (9.x), Gotenberg 8 for PDF rendering,
  an S3-compatible store for native buckets, and says the machine-token mint needs no `FRAMEWORK_URL`.
- **Smaller generated nodejs services by default.** `genesis_buildService` takes `buildOptions`
  (`{ stripComments, includeUnitTests }`, default `{ stripComments: true, includeUnitTests: false }`):
  the comments of `src/**/*.ts` are stripped (tool directives, license headers, `/// <reference>`
  lines and your library / edge modules stay) and no unit tests ship (neither the generated
  `src/__tests__/` nor the runtime's own suites; `npm test` now runs with `--passWithNoTests`).
  `stripComments: false` keeps the comments, `includeUnitTests: true` ships the tests. Nodejs only:
  another language that names an option answers `GENESIS_BUILD_OPTION_NOT_SUPPORTED`; a malformed
  option `GENESIS_BAD_BUILD_OPTIONS`. The build and the job echo `buildOptions` (#9631, #9632).
- **The runtime library is never charged.** The `src/common/` copy of every nodejs service (and
  `mindbricks-common/` of a rust one) is generated, pushed and delivered, but its lines are left out
  of `addedLines`, `files`, the file list and `tokens`; the job shows them apart as `runtime`
  (#9633).
- **The validate tools answer small.** `genesis_validateService` and `genesis_validateApplication`
  answer the first 50 errors in full (`errorsTotal`, `errorsOffset` / `errorsLimit`,
  `nextErrorsOffset`, and `errorCodes` when a page leaves some out), the warnings grouped by code
  (`warningsByCode`: code, count, first 5 paths, message; `includeWarnings: true` for the list) and
  `notChecked` grouped by context (`notCheckedByContext`; `includeNotChecked: true` for the list).
  The `422` of `POST /validate/service` no longer repeats its findings under `error.details`, and
  every tool answers one line of JSON (#9622).
- **Builds push to your own repositories.** `genesis_buildService` takes `target`
  (`{ provider: "github" | "gitlab", namespace, baseBranch? }`). With a target, the build pushes
  the service to `<codename>-<service>-service` in that account, organization or GitLab group:
  - on a GitLab group, the repositories go under a `<codename>` subgroup;
  - a missing repository is created, private and empty;
  - each changed service gets one commit, straight to the base branch, never forced;
  - an unchanged service gets no commit and counts 0 lines.

  The manifest rule keeps your files and `service-files/`. The job answers `commitSha` and
  `repository` (`url`, `branch`, `result`: `pushed`, `unchanged` or `measured`). The account is
  the one connected in the Genesis portal; Genesis keeps no git token.
  `GENESIS_GIT_NOT_CONNECTED` / `GENESIS_GIT_RECONNECT_REQUIRED` mean: connect it there, then
  build again.
- `dryRun` now defaults to `false` with a target and `true` without one. `dryRun: true` with a
  target measures against your repository and writes nothing. A build with neither answers
  `GENESIS_TARGET_REQUIRED` (it replaces `GENESIS_DRY_RUN_REQUIRED`).
- Pull-request mode (`push: "pr"`) is still not available (`GENESIS_OPTION_NOT_AVAILABLE`).
- The Compiler API page, the compile-results page, the deploy page and the
  compiler-api / deploy / run-and-test skills describe the push.
- **Plan, credit and the overdraft rule are live on the API.** Validation, builds and diagrams
  need a Genesis plan with API access (`402 GENESIS_ACCESS_REQUIRED`). A dry run (with or
  without a target) needs access only, never credit. A build that pushes needs credit left
  (`402 GENESIS_INSUFFICIENT_CREDIT`, with `balance`, `creditLimit` and `usedCredits`) and is
  checked again before each further service: the service that started finishes, the rest end
  with the new job status `skipped` and the build ends `partial` with the reason. A plan
  check Genesis cannot make starts nothing (`503 GENESIS_RIGHTS_UNAVAILABLE`); a sign-in token that
  expires mid-build answers `GENESIS_AUTH_EXPIRED`, so the guide recommends the API key for builds.
- **1 credit = 1000 added lines.** `tokens` on a job is now its credit (added lines / 1000, 4
  decimals), no longer its added lines. Only a pushed service is charged, so dry runs stay free.
  The guide (sections 3, 4.4, 4.5, 6, 8, 10), compile-results, the compiler-api skill, the README
  and the tool descriptions say so.
- The board shows the applied design system on Overview and opens it in Documents even when
  the mind-set design pipeline is unavailable.
- The board's Blueprint tab includes the secret warnings from `mindset validate` in its
  overall and per-module counts and shows them in the relevant module panels.
- **`genesis_getServiceBuild` answers small by default.** A job no longer carries its file list
  (up to 2000 paths, more than 100k characters for a large service) unless you ask: it answers
  `fileSummary` (`count`, `truncated`, `addedLines`, `deletedLines`, and `topDirs`, the 10
  folders with the most changed files). `includeFiles: true` pages the list (`filesPrefix`,
  `filesOffset`, `filesLimit`, default 200, at most 2000; the answer has `filesTotal` and
  `nextOffset`). A succeeded job keeps the last 10 log lines unless `includeLog: true`; a failed
  job keeps its whole log tail. The API answer itself is unchanged. The compiler-api page (4.5),
  compile-results and the compiler-api skill say so.
- **`genesis_validateApplication` answers the warnings of a valid blueprint.** A `200` now carries
  `warnings` (`path`, `code`, `message`; `[]` when there are none) from the same check, as
  `genesis_validateService` does; the `422` is unchanged.
- **A build archive is complete or it is not kept.** Genesis could keep a service archive cut
  short (its gzip ending early), so `genesis_deliverService` answered `GENESIS_ARCHIVE_INVALID`
  (`Z_BUF_ERROR`) for a succeeded job. Genesis now checks each archive before keeping it, and
  `genesis_deliverService` says that a cut archive needs a new build: downloading it again gives
  the same bytes. An archive kept before the fix needs a rebuild of that service.
- **Self-hosted services trust each other without the platform.** An API-mode build sets
  `PROJECT_ID` in every slot file (the blueprint id, else the codename), and each nodejs service
  publishes its own JWKS; peers verify each other through their own `SERVICE_<NAME>_URL` addresses,
  or a pinned `SERVICE_<NAME>_PUBLIC_KEY_PEM`. The deploy and run-locally pages say so (#9592).
- **Testing on the default local stack.** `simulate-capture` (Path B) answers on blank provider keys,
  where the provider runs the mock; live keys and production still answer 404. A `$ENV:NAME`
  `superAdminIdentifier` reaches the env as the reference (an unset NAME falls back to the default).
  The test transport lists and runs `services[].cronJobs` (census `kind`; a skipped run answers
  `ran: false` with `outcome.reason`; new codes `TEST_TRANSPORT_CRON_AMBIGUOUS` and
  `TEST_TRANSPORT_CRON_INPUT_UNSUPPORTED`). testing.md sections 5-7 (#9593, #9595, #9596).
- **Compiler.** A list API's declared `requestParameter` or bare `selectBy` name no longer doubles as
  the auto filter of the same-named property (new warnings `LIST_PARAM_NOT_A_FILTER`,
  `LIST_SELECTBY_MAPPED_TERM_INERT`) (#9594). Designer-authored role-gated auth APIs are MCP tools,
  and so are the auth user-management built-ins on nodejs; an agent calls them only with the
  caller's own session (#9590).
- **New patterns (OpenAPPL 1.104.0, nodejs).** `authentication.builtInApiChecks` attaches validation
  checks to the built-in auth APIs (#9587); `basicSettings.requirementCheck` makes a property
  required by a condition on every write path (#9588); `chatSettings.confidential` keeps an
  agent's conversations readable by their owner only, and agent run and session content is no
  longer indexed in Elasticsearch for any agent (#9589).
- **OpenAPPL 1.105.0 (nodejs).** `userSettings.systemManagedUserProperties` keeps a custom user property
  off every built-in create door and makes `updateUser` / `updateProfile` refuse it with 400 (#9623).
  `ValidationAction.errorMessageScript` computes the refusal message and `FetchObjectAction.notFoundMessage`
  sets the required-fetch 404 message (#9628). `basicSettings.sortByEnumOrder` sorts an Enum by its
  declaration order on SQL stores (#9627). `kafkaSettings.notFoundRedeliverSeconds` redelivers an event
  whose target row is not written yet, bounded by a window, then dead-letters (#9624; pitfalls section 13).
- **Lists.** An unpaged list answers in its own order, and `topPick` takes the first rows of that order
  (#9626). New validation codes `ENUM_ORDER_ON_NON_ENUM`, `ENUM_ORDER_UNSUPPORTED_STORE` and
  `LIST_AUTO_FILTER_UNDER_SCOPE_CLAUSE` (an auto filter is ANDed with your own scope clause, #9629).
- **Payments.** A new payment attempt cancels or records the provider intent the old one left behind, and a
  late capture of it reaches the review and refund path; testing.md Path B can simulate such a stray capture
  (`{ paymentId }`, retired attempts only) (#9625). A late invoice lifecycle event no longer fires a hook on an
  invoice that has moved on; custom-code.md shows the guarded write with `invoice.issuedAt` and `firedAt`
  (#9630).
- **Self-hosted builds.** The test-transport machine-token mint asks the peer's own JWKS for `mbLanguage`
  (testing.md, deploy.md, run-locally.md) (#9612).
- **Runtime package (preparation).** The Compiler API knows the build option `runtimePackage`; it answers
  400 `GENESIS_BUILD_OPTION_NOT_SUPPORTED` until the runtime package `@mindbricks/genesis-common` is
  published. A generated nodejs service now carries its AI providers manifest as `src/ai-providers-manifest.ts`,
  outside the runtime `src/common/` (#9633).
- **OpenAPPL 1.106.0 (nodejs).** `relationSettings.dbForeignKey` adds a NOT VALID same-service foreign key at boot,
  and relations get associations without database constraints (#9642); `userSettings.loginThrottle` configures or
  switches off the login throttle (#9638).
- **Login.** Password login is throttled by default per account and per account+IP (429 with Retry-After); a
  non-string identifier answers 400 `INVALID_PARAMETER_TYPE` (#9638). Inter-service GET/HEAD calls retry on
  transport errors and 502/503/504 inside one deadline (#9644).
- **Generated images and compose.** No keystore in an image: `MB_SECRETS_FILE` or env at run time, a generated
  `.dockerignore` (#9637); non-root uid 1000, a `/health` HEALTHCHECK, no unit tests in `dist/` (#9646); no npm cache
  layer (#9647). The compose stack caps every container's memory and mounts the dev keystore read-only; deploy.md and
  run-locally.md say so (#9648).
- **HTTP.** With CORS control off a service trusts its own origins only (`FRONTEND_URL`, `ALLOWED_ORIGINS`; the test
  slot answers other origins without credentials) (#9639); listener timeouts 65 s / 66 s / 300 s (#9645); no
  X-Powered-By, `/mscript-sample` on dev and test only (#9650).
- **Data and events.** Dropped db-change events are redelivered from the action outbox (#9635); the onDelete cascade
  runs in one SQL transaction (#9636); a re-sent Kafka event with the same envelope id runs once (`sys_consumed_event`,
  #9640); the boot schema step runs under a cross-replica lock (`SCHEMA_LOCK_WAIT_MS`, #9643).
- **MCP bridge.** Redis-shared rate limits (`REDIS_URL`, fail-open) and a Biome config (#9641, #9649).
- **Runtime package (default).** Supersedes the preparation line above: nodejs builds take
  `@mindbricks/genesis-common` by default in API and managed mode when the exact version is published; jobs answer
  `runtimeMode`; `buildOptions.runtimePackage: false` or `GENESIS_RUNTIME_PACKAGE=off` copies the runtime (#9633).

## 0.10.2 (pre-release)

- **No admin console in a Genesis build.** The generated services no longer carry the `/admin`
  console page, `/admin/bootsummary`, the log and elastic-log admin reads, the search-index
  resync, the big-load run triggers or the super-admin password reset: each needed a grant
  from the Mindbricks platform, which a Genesis build does not use, so they could only refuse.
  `/admin/health` stays, and the stored-view `repair-all` route of the bff now opens to a
  platform operator session only. The run-locally page (section 6) says how to do these jobs on
  your own infrastructure: the service log, a restart or redeploy, migrations on your database.

## 0.10.1 (pre-release)

- The README lists `genesis_buildDiagrams` among the MCP tools and describes the diagrams (what
  the set holds, where it is written, that it is free and refreshed on request).

## 0.10.0 (pre-release)

- **Project diagrams.** The new tool `genesis_buildDiagrams` (`POST /diagrams`) draws every
  Mermaid diagram of the blueprint and writes the set to `diagrams/diagrams.json` of the project.
  It is free (no credit, no build); run it again after a blueprint change to refresh the set.
  - Three tops: the architecture, the data model and the event flow. Each opens the diagrams
    under it: a service, its data model, an entity, a business API, a topic, a saga.
  - A blueprint that does not validate is still drawn; the answer says so with the first errors.
  - A build of the document service carries the same set in its `diagrams/diagrams.json`.
- **The board's Diagrams tab:** the three tops, a click on a box opens the diagram under it, a trail
  back, every link listed under the drawing, the validation state, and a warning when the
  blueprint changed since the draw. The renderer (mermaid 11.15.0) is fetched once, checked against
  its pinned sha256 and kept under `~/.genesis-set/vendor/`; `GENESIS_MERMAID_FILE` names a local
  copy instead.
- The Compiler API corpus page (4.7), the compiler-api skill and the `genesis init` instructions
  describe the diagrams.
- **Deploying the frontend:** Genesis writes no frontend deploy files, so the deploy guide (section 7),
  the genesis-deploy skill and the genesis-frontend skill now say how you write the frontend's
  deploy config for the target the user picks, set the API host per environment, point the
  backend's `FRONTEND_URL` at the frontend and verify it in a browser.
- **A build archive is kept for 3 hours** (was 7 days): deliver right after the build; a later
  delivery answers `GENESIS_ARCHIVE_EXPIRED` and the service is built again.

## 0.9.0 (pre-release)

- **Delivery: a succeeded build comes to this machine.** `genesis_deliverService` downloads a
  service job's generated tree (`GET /jobs/:jobId/archive`, a short-lived link, sha256
  checked) and applies it to `<project>/<codename>-<service>-service/` with the manifest rule:
  - generated files are written; generated files no longer made are deleted (an edited one is
    kept and reported);
  - your files, `service-files/` and `.git` are kept;
  - no git command runs; `dryRun: true` shows the plan.
  Delivery is open to every Genesis account. Where Genesis turns it off for an account, the
  tool answers `GENESIS_DELIVERY_NOT_ENABLED`.
- **The `genesis-frontend` skill:** after the design system is picked, the frontend is built
  from the delivered frontend service's prompt docs, one step at a time with subagents, and the
  progress is kept in `design/frontend-progress.md`.
- **The board's Frontend tab:** the prompt docs in catalog order, the architect docs and the
  progress.
- The Compiler API corpus page, the compiler-api and deploy skills, and the `genesis init`
  instructions describe delivery.

## 0.8.0 (pre-release)

- **Design systems for the frontend.** Genesis serves a catalog of style references (tokens,
  components, imagery, do's and don'ts, an agent prompt guide), and two new tools reach it:
  `genesis_listDesignSystems` (`GET /design-systems`) and `genesis_applyDesignSystem`
  (`GET /design-systems/:slug`, written to `design/DESIGN_SYSTEM.md` of the project).
  - The new skill `genesis-design-system`: before the first frontend work the agent proposes the
    five systems that fit the frontend spec, the user picks one, and every frontend brief
    follows `design/DESIGN_SYSTEM.md`. The product takes the look, never the brand.
  - The board shows the chosen system on its Overview and the file under Documents.
  - The `genesis init` instructions name the step.

## 0.7.1 (pre-release)

- **The board closes after 30 minutes without use** (was an hour without a request). The open page
  refreshes every 3 seconds; that refresh no longer keeps the board alive, only use does (a page
  load, a click, a key, a scroll, a tab change). A closed board's page says so and how to open it
  again (`genesis board`).

## 0.7.0 (pre-release)

- **The board's Blueprint tab shows every module of the blueprint.** A list on the left holds the
  project settings, authentication, the BFF and notification services, each service with its
  data objects and business APIs, and any other top-level section, each with its validation
  problem count. Picking one shows its JSON and the `mindset validate` problems inside it in a
  panel on the right, with its path to copy.
  - A secret written into the blueprint as a literal is hidden in the panel; `$ENV:NAME`
    references and `ENTER_CREDENTIAL` are shown as they are.
  - On a narrow screen the panel comes first and the list below it.

## 0.6.0 (pre-release)

- **The board reads the mail sink instead of running one.** The mail sink is infrastructure like
  the database: the generated docker-compose stack runs one (Mailpit), and for a service run
  natively the agent starts the same Mailpit on the `localhost:10465` its `.dev.env` names
  (written by the Genesis build, never by hand).
  - The board's Mail tab reads it through Mailpit's API (`GENESIS_MAILPIT_URL`), lists the mail
    and SMS with their codes, and clears it with the write cookie.
  - When no sink answers, the tab says how to start one.
  - genesis-set no longer opens an SMTP port, and `GENESIS_MAILSINK_PORT` is gone.
- **The board's document view wraps long lines:** code blocks, tables, long words and the panel
  column no longer stretch the page sideways.

## 0.5.0 (pre-release)

- **The mail sink:** the board runs a mail sink on `127.0.0.1:10465` and has a **Mail** tab.
  Mail and SMS that the generated services cannot deliver (no email or SMS provider) land
  there with their text, recipients and the codes in them. Run the services with
  `MAILSINK_HOST` / `MAILSINK_PORT`; `genesis board` prints them, and the agent's board tool
  answers them.
- **The design flow is a strong recommendation, not part of the standard:** it is mind-set's
  spec-driven method for the quality of the blueprint; the OpenAPPL standard requires only the
  blueprint.
  - The `genesis init` instructions start with the design. When the user explicitly asks to
    skip it, the agent names the quality risk once and writes the blueprint directly.
  - The board shows a blueprint without design documents as "design skipped" and follows the
    blueprint.

## 0.4.0 (pre-release)

- **`genesis board`:** a local board for a genesis project. It is read live from the folder and
  shows:
  - the design flow with each document's state and `design-check` result;
  - the rendered documents;
  - the interview (status, coverage ledger, open questions);
  - the blueprint with its validation;
  - the project and global keys;
  - the next step.

  It runs on 127.0.0.1:4747 (bookmarkable, read-only); the link `genesis board` opens can
  change keys. One board per project, reused. The agent gets it with `genesis_openBoard`, and
  the `genesis init` instructions tell it to offer the board.
- **Projects:** `genesis init` writes `.genesis/project.json` (a random id and a name).
- **Project keys:** they live in the home folder under that id. Inside a project,
  `genesis_requestKey` stores a project key by default, `genesis_listKeys` labels each key's
  scope, and `genesis_writeKeyToEnvFile` prefers the project key. `genesis keys` stays global.

## 0.3.0 (pre-release)

- `genesis init [<folder>] [--dry-run]` prepares a project folder so the agent works the
  OpenAPPL + Genesis way from its first session. It writes a marked block into `CLAUDE.md` and
  `AGENTS.md` (the order of work with the skill for each step, and the key rules) and creates
  `design/` and the env and secrets lines of `.gitignore`; it prints the API key status and a
  starter prompt. Content outside the block is kept, and a second run changes nothing.

## 0.2.1 (pre-release)

- A stored key is shown as its type prefix and last four characters (`sk_mbx_...9f3a`,
  `sk_test_...a1b2`) in `genesis config show`, `genesis doctor`, the install key step and the
  key page, so the user can tell which key is set and whether it is a test or a live key. At
  least eight characters always stay hidden; a shorter value is only shown as "set". The agent
  tools still answer set or empty only.

## 0.2.0 (pre-release)

Needs mind-set `^0.2.0`.

- The command is `genesis`, the same name as its MCP server; `genesis-set` still works as an
  alias (and keeps `npx @mindbricks/genesis-set ...` working). Every message, skill and
  guide names `genesis`. The data folder stays `~/.genesis-set`.
- The MCP server exits only after its answers are written out; before, an answer over 8 KiB
  could be cut when the client closed stdin.

## 0.1.0 (pre-release)

First version, published with the Genesis Compiler API open for dry-run builds.

- Published as `@mindbricks/genesis-set` (the command is `genesis-set`), like
  `@mindbricks/mind-set`.
- `genesis-set install | update | uninstall | doctor` for Claude Code (`~/.claude/skills`)
  and Codex (`~/.agents/skills`); installs or updates mind-set `^0.1.0` when needed and never
  replaces a mind-set skill.
- A local MCP server (no dependencies) with the tools `genesis_validateApplication`,
  `genesis_validateService`, `genesis_buildService`, `genesis_getBuilds` and
  `genesis_getServiceBuild`; `install` registers it for Claude Code (`~/.claude.json`) and
  Codex (`~/.codex/config.toml`). It reads the blueprint from the local file and sends it
  inline, checks the size first, and authenticates with `GENESIS_API_KEY` or the home config
  file (`genesis-set config set-key`).
- Keys without the chat: the MCP server serves a local key page (127.0.0.1, token link, closes
  when idle). Four more tools (`genesis_requestKey`, `genesis_listKeys`, `genesis_openKeyManager`,
  `genesis_writeKeyToEnvFile`) register a key, hand the user the page link, report set / empty,
  and copy a stored key into a gitignored env file. The agent never sees a value.
- `genesis-set install` ends with a key step that names the portal's API keys page and, on a
  terminal, reads the Genesis API key hidden; the missing-key message and `doctor` name the page.
- Four skills: `genesis-compiler-api` (the five tools), `genesis-generated-code` (procedure
  additions, custom code, runtime pitfalls), `genesis-run-and-test` and `genesis-deploy`.
- The corpus pages `compile-results`, `custom-code`, `run-locally`, `testing`, `deploy` and
  `pitfalls` (#9168): the shared compiler knowledge genesis-set needs, written in genesis-set's own
  sources (the platform side stays as it is).
- The corpus: the Compiler API guide and the Genesis additions to the mind-set procedures
  (payment and subscription runtime ladders, webhook and plan provisioning, the mailbox
  runtime check, per-language support, compile steps).
