# The Genesis Compiler API

> **Where the code goes** (section 7): a build with a `target` pushes each service to the user's
> own GitHub or GitLab repository (connected in the Genesis portal); a dry run generates and
> measures without writing anywhere. `genesis_deliverService` brings a succeeded service build to
> this machine either way; delivery is open to every Genesis account. Do not tell a user a validation or a build ran when you did not see its answer, and
> do not invent one: when a call answers `GENESIS_UNREACHABLE`, say the API could not be
> reached and stop.

The Genesis Compiler API compiles an OpenAPPL blueprint into the source code of its services.
You write and validate the blueprint locally with mind-set; Genesis turns it into code; you run,
test and deploy that code yourself. No project is created or managed anywhere: everything the
compiler needs comes from the blueprint and the request.

You call it through the `genesis_*` MCP tools that genesis-set installs (section 3). For CI or a script
without an agent, the same endpoints are plain REST (section 9).

## 1. What Genesis generates

- Every service of the blueprint: `auth`, `bff`, `notification`, the agent hub when it is
  declared, and each business service, in the language of the request (`nodejs` unless the API
  enables more).
- The derived services: `mcpbff` (always nodejs), `document` (the project's documentation
  service) and `frontend` (the per-service frontend prompt documents). They are part of the
  service list `genesis_validateApplication` answers.
- Not generated: the admin panel (`panel`) and a platform SDK repository (`sdk`). Asking for them
  answers `422 GENESIS_SERVICE_NOT_AVAILABLE`.
- Optionally, per build, deploy artifacts for your own deploy (section 7 and [deploy.md](deploy.md)).

Genesis never deploys anything and never runs your services.

## 2. Identity comes from the blueprint

- The **codename** is `projectSettings.basicSettings.name`: one lowercase word. It prefixes the
  repository names (`<codename>-<service>-service`), index names and event topics, and it is the
  `codename` filter of `genesis_getBuilds`. Choose it once: renaming it later renames everything
  generated from it.
- The display name is `projectSettings.basicSettings.fullname`.
- The generated services may use a **project id**. When you create a new blueprint, write a
  stable id into it once (a fresh UUID) and never change it. To Genesis that id is an opaque
  label: it selects nothing, so the same blueprint compiles the same way for any account.
- There is no binding file in the project folder, and genesis-set never writes one.

## 3. Setup

1. `genesis install` registers the MCP server `genesis` for Claude Code and Codex. Restart
   the agent afterwards so it loads the tools.
2. The API key.
   - **Getting it:** the user creates it on the Genesis portal's API keys page,
     `https://portal.genesiscompiler.com/keys` (for the stage API `sapi.genesiscompiler.com`,
     `https://stage.genesiscompiler.com/keys`). It is shown once. Give the user that link.
   - **Setting it:** the environment variable `GENESIS_API_KEY`, or `genesis config set-key`
     run by the user in their own terminal. That command reads the key from stdin and stores it
     in `~/.genesis-set/config.json`, readable only by the user. `genesis install` offers the
     same prompt at its end when it runs on a terminal.
   - **Easiest with an agent:** `genesis_requestKey` with `name: "genesis-api-key"` answers the
     local key page link; the user pastes the key there, and the genesis_* tools use it at once.
   - **Never** ask the user to paste the key into the chat, a project file or the blueprint, and
     never print it.
   - **Use the API key for builds**, not a sign-in token: Genesis checks the account's plan before
     a build and before each further service of it, and a sign-in token can expire in the middle
     (`GENESIS_AUTH_EXPIRED`). An API key does not expire.
   - A call without a key answers `GENESIS_API_KEY_MISSING`. Its message names the portal page
     and how to set the key: pass it on as it is.
3. The API base is `https://api.genesiscompiler.com`. Change it only when the user names
   another one (`GENESIS_API_BASE`, or `genesis config set-base <url>`).
4. `genesis doctor` says where the key comes from and which key it is (type prefix and last four
   characters, never the whole key), the API base and
   whether each agent has the MCP server.

## 4. The tools

| Tool | Endpoint | Use it to |
|---|---|---|
| `genesis_validateApplication` | `POST /validate` | Validate the whole blueprint; learn the codename and the services Genesis would build. |
| `genesis_validateService` | `POST /validate/service` | Validate one service, from the whole blueprint or from that service's JSON alone. |
| `genesis_buildService` | `POST /builds` (one service) | Compile one service; answers its `jobId`. |
| `genesis_getServiceBuild` | `GET /jobs/:jobId` | Follow one service build to its end and read its result. |
| `genesis_getBuilds` | `GET /builds` | List your builds, newest first. |
| `genesis_listDesignSystems` | `GET /design-systems` | The design system catalog for the frontend (the genesis-design-system skill). |
| `genesis_applyDesignSystem` | `GET /design-systems/:slug` | Write the picked system to `design/DESIGN_SYSTEM.md` of the project. |
| `genesis_deliverService` | `GET /jobs/:jobId/archive` | Bring a succeeded service build to this machine (section 7). |
| `genesis_buildDiagrams` | `POST /diagrams` | Draw every diagram of the blueprint into `diagrams/diagrams.json` of the project (4.7). Free. |

Every answer is JSON: the API's body with `httpStatus` added. A failure is always
`{ "error": { "code": "GENESIS_...", "message": "...", "details": {} } }` and the tool marks
it as an error. Report the code and the message; do not paraphrase a failure into a success.

### 4.1 The blueprint source

- `blueprintPath`: the blueprint JSON file on this machine. The tool reads it, checks the size
  (10 MiB of compact JSON, the API's limit) and sends the object inline. The path itself is never
  sent. A file over the limit answers `GENESIS_BLUEPRINT_TOO_LARGE` with
  `details.checkedLocally: true` before anything is sent; a missing file
  `GENESIS_BLUEPRINT_FILE_NOT_FOUND`; a file that is not one JSON object
  `GENESIS_BLUEPRINT_FILE_INVALID`. A relative path is read from the folder the agent was
  started in: prefer an absolute path.
- `fragmentPath` (`genesis_validateService` only): a JSON file holding one entry of the
  blueprint's `services` list.
- `rootPath` (`genesis_validateService`, with `fragmentPath` only): a JSON file holding the
  blueprint's `projectSettings` and / or `authentication`; the whole blueprint file will do. The
  tool sends those two members as `blueprint.root`, nothing else of the file (4.3).
- `repo`: `{ "provider": "github" | "gitlab", "repo": "<owner>/<name>", "ref", "path" }`, the
  blueprint in a git repository, for CI. It is passed through as given. **Not available yet:**
  the API answers `422 GENESIS_BLUEPRINT_SOURCE_NOT_AVAILABLE`; use `blueprintPath`.

Give exactly one source. An unknown argument is refused (`GENESIS_BAD_ARGUMENTS`) before any
call: the tools send the blueprint and the parameters they name, nothing else.

### 4.2 `genesis_validateApplication`

Arguments: the source, optional `language`, optional `services` (check only that these exist and
can be built), the view arguments below and `previousBlueprintHash` (delta answers, below).

- `200 { "valid": true, "codename", "language", "openapplVersion", "blueprintHash", "services": [...], "warnings": [...] }`:
  `services` is the build order Genesis uses; `warnings` lists the warnings of the same check
  (`path`, `code`, `message`; `[]` when there are none), as `genesis_validateService` answers them.
- `422 { "valid": false, "openapplVersion", "blueprintHash", "error": { "code": "GENESIS_BLUEPRINT_INVALID", "details": { "errors", "warnings" } } }`:
  every finding has `path`, `code` and `message`. Fix the blueprint, run `mindset validate`
  again, then call again.
- `openapplVersion` (every validate answer, the build and the job too) is the OpenAPPL version
  the compiler runs. The tool compares it with the local mind-set corpus
  (`~/.mind-set/current`): when the corpus is older, the first such answer of the session
  carries `corpusWarning` (once per session). Fields and rules added since are missing from the
  corpus you author with: tell the user to run `mindset update` (`mindset doctor` reports the
  same gap; when an update keeps the version, a mind-set with that corpus is not released yet).

The tool answers a compact view of that answer (the API's own answer is unchanged), the same for
both validate tools:

- `errors` in full, the first 50, with `errorsTotal` and `nextErrorsOffset` (`null` on the last
  page). `errorsOffset` / `errorsLimit` (at most 1000) page them. When a page leaves errors out,
  `errorCodes` counts every code (`{ code, count }`), so no kind of error is hidden.
- `warnings` grouped by code as `warningsByCode`: `{ code, count, paths: the first 5, message }`,
  with `warningsTotal`. `includeWarnings: true` answers the whole list as `warnings`.
- A `422` of this tool has its findings lifted to the top level; `error` keeps `code` and
  `message`.
- Every tool answers one line of JSON (no indentation).
- `429 GENESIS_RATE_LIMITED`: the validation budget (per user, per minute, shared with
  `genesis_validateService`) is spent; wait a minute. Do not loop on validation.

**Delta answers.** On the next round, pass the `blueprintHash` of your last answer of the same
tool (and service) as `previousBlueprintHash`. The tool sends the findings it kept from that
answer as `previous`; the answer then lists only what is NEW in `errors`, `warnings` and
`notChecked`, and adds `delta`:

- `delta.totals`: how many findings the check found in all; `delta.unchanged`: how many of them
  the earlier answer had already (per list);
- `delta.resolved`: the findings of the earlier answer that are gone (`{ code, path }` in the
  tool's answer);
- a finding is the same when its list, code, path and the names its message quotes are the
  same: replacing a wrong role `"a"` by another wrong role `"c"` in one role list is one resolved
  and one new, while a change of the surrounding text (the list of defined roles) is not. A
  finding whose path moved (a renamed API) shows as resolved and new; `valid` and the 422
  message count every error, not only the new ones.

A hash the session has not answered (the server was restarted, or another tool's) gives the
full answer and `deltaNote`. The server keeps nothing: a raw API call sends the earlier answer
itself as `previous` (below, section 9). Without `previousBlueprintHash` the answer is the full
one.

Validation is free. A warning is a decision: fix it, or record why it stays (the mind-set
validation rules hold for the Genesis answer too).

### 4.3 `genesis_validateService`

Arguments: `serviceName` and one source (`blueprintPath`, `fragmentPath` or `repo`), optional
`rootPath` (with `fragmentPath`), `language`, the view arguments of 4.2, `includeNotChecked` and
`previousBlueprintHash` (4.2). The API answers `valid`,
`serviceName`, `scope` (`blueprint` or `fragment`), `codename`, `language`, `blueprintHash`,
`errors`, `warnings` and `notChecked` at the top level; a failed check is a
`422 GENESIS_BLUEPRINT_INVALID` whose `error` carries the code and the message only (the findings
are not repeated under `error.details`). The tool answers the compact view of 4.2, and
`notChecked` grouped by context as `notCheckedByContext`: `{ context, count, references: the
distinct references, at most 20, referencesTotal, reasons }`, with `notCheckedTotal`;
`includeNotChecked: true` answers the whole list.

- With the whole blueprint the service is judged exactly as its build will judge it.
- With a fragment the service is judged alone. A finding that only exists because the context is
  missing (another service, a role or user property of the authentication module, a provider or
  log declared in `projectSettings`, the hubs, the integrations) is listed under `notChecked`
  (`code: GENESIS_NOT_CHECKED`, `context`, `reference`, the validator's code as `reason`), never as
  an error. `notChecked` is not a pass: validate the whole blueprint before you build. Among the
  `reason`s: `UNDEFINED_GATE_ROLE` and `UNDEFINED_BUCKET_GATE_ROLE` (a role the authentication
  module declares), `SESSION_FIELD_UNKNOWN` (a custom user property), `JOINT_SOURCE_SERVICE_NOT_FOUND`,
  `TARGET_SERVICE_NOT_FOUND` and a bare `targetObject` / `jointSource` of another service
  (`TARGET_OBJECT_NOT_FOUND`, `JOINT_SOURCE_NOT_FOUND`), and `INTERNAL_API_NOT_FOUND` (`API.<name>`
  also holds the APIs a build generates from project-level providers). A self-prefixed object that
  does not exist (`orders:ordr`) and an `API.<name>` one edit away from a declared API stay errors.
- **With `rootPath`** (`blueprint.root`: `{ "projectSettings"?, "authentication"? }`) the fragment
  is judged inside that root: with `authentication`, roles and user properties are checked, so a
  wrong role is an error again (as in the whole blueprint); with `projectSettings`, the providers,
  logs and the generated APIs. Other services are never in the root: references into them stay
  under `notChecked`. The answer names the members it was judged in (`root`), and `blueprintHash`
  is the sha256 of `{"fragment":...,"root":...}`. A root with any other member (`services`, ...),
  a member that is not an object, or a root sent with the whole blueprint answers
  `400 GENESIS_BAD_ROOT`.
- A fragment whose own name is not `serviceName` answers `422 GENESIS_FRAGMENT_MISMATCH`.
- A severity is the same in both forms: a warning of the whole-blueprint check (for example
  `PUBLISH_ACTOR_TENANT_SESSION_PRECEDENCE`) is a warning of the fragment check too.

Use the fragment form (with its root) while iterating on one service, with
`previousBlueprintHash` from the second round on; use the whole blueprint before a build.

### 4.4 `genesis_buildService`

Arguments: `serviceName`, the source (`blueprintPath` or `repo`), optional `deployTargets`,
`language`, `target`, `dryRun`, `buildOptions` and `idempotencyKey`.

- `buildOptions` says what the generated nodejs code carries. Default
  `{ "stripComments": true, "includeUnitTests": false, "runtimePackage": true }`:
  - `stripComments: true` strips the comments of `src/**/*.ts` (a TypeScript-parser pass before
    the formatter; the emitted typecheck checks the tree after it). Tool directives stay
    (`@ts-expect-error`, `@ts-ignore`, `biome-ignore`, `eslint-disable`), and so do license
    headers (`/*!`, `@license`), `/// <reference>` lines and your own library and edge modules
    (`src/lib/functions/`, `src/lib/edge/`). `false` keeps every comment.
  - `includeUnitTests: false` ships no unit tests: neither the generated `src/__tests__/` nor the
    runtime's own suites. `npm test` passes with no tests; the jest setup and the test transport
    stay, so you can add your own. `true` ships them.
  - `runtimePackage: true` makes the service depend on the runtime as the npm package
    `@mindbricks/genesis-common`, pinned to one exact version
    (`"common": "npm:@mindbricks/genesis-common@<version>"` in its `package.json`), instead of
    carrying it as `src/common/`; the generated imports (`from 'common'`) stay the same, and
    `npm install` fetches the runtime from the public npm registry. The pin is used only while
    that version is published and holds exactly the runtime this compiler would copy; otherwise
    the build copies the runtime into `src/common/` and the job says why (`runtimeMode`, below).
    That is normal right after a runtime change, until its package version is published. A
    request with `true` is never refused. `false` copies the runtime into `src/common/`.
  - The options act on nodejs code only: a build in another language that names one answers
    `400 GENESIS_BUILD_OPTION_NOT_SUPPORTED`; an unknown option or a value that is not `true` /
    `false` answers `400 GENESIS_BAD_BUILD_OPTIONS`. The build and the job answer the options they
    used (`buildOptions`). Only an option that differs from the default makes it another request
    for the `Idempotency-Key`.

- `target` is where the code goes: `{ "provider": "github" | "gitlab", "namespace", "baseBranch"? }`
  (section 7). With a target the build pushes; `dryRun` defaults to `false`. Without one it
  defaults to `true`, and a build with neither answers `422 GENESIS_TARGET_REQUIRED`.
- `dryRun: true` with a target measures the build against the user's repository and writes
  nothing there: no repository is created, nothing is committed or pushed.

- `202 { "build": { "id", "status": "queued", ... }, "jobId", "idempotencyKey" }`. The build runs
  asynchronously; follow `jobId` with `genesis_getServiceBuild`.
- The tool sends a fresh `Idempotency-Key` and returns it. If the answer is lost (a timeout, a
  dropped connection), call again with the SAME `idempotencyKey` and the same arguments: you get
  the same build (`200`), never a second one. The same key with a different request answers
  `409 GENESIS_IDEMPOTENCY_CONFLICT`. A new build needs no key (omit it).
- Refusals before the build starts: `402 GENESIS_ACCESS_REQUIRED` (the plan has no API access),
  `402 GENESIS_INSUFFICIENT_CREDIT` (a build that pushes, with no credit left: top up; a dry run
  needs no credit), `GENESIS_SERVICE_UNKNOWN` (with `details.available`),
  `GENESIS_SERVICE_NOT_AVAILABLE` (panel, sdk), `GENESIS_BLUEPRINT_INVALID` (the same findings as
  4.2), `GENESIS_TARGET_REQUIRED`, `GENESIS_BAD_TARGET`, `GENESIS_OPTION_NOT_AVAILABLE` (`push: "pr"`),
  `GENESIS_GIT_NOT_CONNECTED` / `GENESIS_GIT_RECONNECT_REQUIRED` (the git account; section 7),
  `GENESIS_UNKNOWN_DEPLOY_TARGET` / `GENESIS_BAD_DEPLOY_TARGETS` (with `details.allowed`),
  `GENESIS_LANGUAGE_NOT_ALLOWED`.

### 4.5 `genesis_getServiceBuild`

Argument: `jobId`. Answers `{ "job": { ... } }`: `status` (`pending`, `running`, `succeeded`,
`failed`, `cancelled`, `skipped`), times, `addedLines`, `deletedLines`, `files`, `fileSummary`, `tokens` (the
job's credit, section 6), the `manifest` summary, `deployArtifacts`, `commitSha`, `repository`
(a build with a target), `archive`, `error`, and the tail of the build log. How to read each
field and each failure: [compile-results.md](compile-results.md).

The tool keeps the answer small (the API's `GET /jobs/:jobId` itself is unchanged):

- Instead of the file list (up to 2000 paths) it answers `fileSummary`: `{ count, truncated,
  addedLines, deletedLines, topDirs }`, `topDirs` being the 10 folders (first two levels; `.` is
  the repository root) with the most changed files, each with its `files`, `addedLines` and
  `deletedLines`.
- `includeFiles: true` answers a page of the list: `fileList`, `filesTotal` and `nextOffset`
  (`null` on the last page). `filesPrefix` keeps the paths under a folder (`"src/controllers/"`),
  `filesOffset` (default 0) and `filesLimit` (default 200, at most 2000) page it; giving any of
  them includes the list.
- A `succeeded` job keeps the last 10 lines of its log tail (`logLinesOmitted` counts the rest);
  `includeLog: true` keeps all of them. A failed or cancelled job always keeps its whole log tail.
- Poll with the compact default; ask for the files or the log once the job is final.

- Poll with a growing interval: 5 s, then 10 s, then every 30 s, and stop at a final status
  (`succeeded`, `failed`, `cancelled`, `skipped`). Never report a build you did not see finish.
- `404 GENESIS_JOB_NOT_FOUND`: the id is wrong, or the job is another account's.
- A build whose worker stopped is failed with `GENESIS_BUILD_INTERRUPTED`: start a new build
  (a new key).

### 4.6 `genesis_getBuilds`

Filters: `codename`, `status` (`queued`, `running`, `succeeded`, `partial`, `failed`,
`cancelled`), `serviceName`, `since` / `until` (ISO 8601), `limit` (default 20, at most 100) and
`cursor` (the `nextCursor` of the previous page; `null` on the last page). Each build lists, per
service, `serviceName`, `jobId`, `status`, `addedLines` and `deletedLines`. A bad filter answers
`400 GENESIS_BAD_FILTER`, a cursor this API did not give `400 GENESIS_BAD_CURSOR`. Use it to find
a `jobId` again after a lost session, and to show the user what was compiled.

### 4.7 `genesis_buildDiagrams`

Draws every Mermaid diagram of the blueprint and writes the whole set to
`<project>/diagrams/diagrams.json`, replacing the one there. It is free (no credit, no build) and
rate limited per account on its own budget. Run it again after a blueprint change: that is the
refresh. Without `blueprintPath` / `repo` it sends `blueprint.json` of the current project.

- **Three tops, each opening the diagrams under it:**
  - **Architecture:** the services and their stores, Kafka and sagas. A service opens its
    flowchart, which opens its data model, its events in and out, its business APIs (each API
    opens its sequence diagram), the traffic with each peer service and its sagas.
  - **Data model:** one box per service. A service opens its ERD, an entity opens its data object
    (APIs, relations, topics, lifecycle and access).
  - **Event flow:** one box per service. A service opens its event chains, a topic opens its
    publisher -> Kafka -> consumer sequence.
- Diagrams no top leads to are listed under `others` (auth flows, the event hub, external maps).
- **An invalid blueprint is still drawn:** the answer says `valid: false` with the first errors,
  and the diagrams show what the blueprint holds now. Only a blueprint nothing can be drawn from
  answers `422 GENESIS_BLUEPRINT_INVALID`.
- The answer is a summary (file, count, tops, validity). The set itself stays in the file; show
  it to the user on the board's Diagrams tab (`genesis_openBoard`), where a click on a box opens
  the diagram under it.

The file (`genesis-diagrams/1`): `{ codename, blueprintHash, generatedAt, valid, validation?,
roots: [{ key, title, id }], others: [id], count, diagrams: { <id>: { kind, service, api, title,
type, mermaid, regions: [{ nodeId, kind, target, to }] } } }`. The id is
`<kind>/<service>/<api>`, each part URI-encoded. `mermaid` is bare Mermaid source (no fence, no
`click` lines); a region's `nodeId` is the node in that source and `to` is the id of the diagram it
opens (null when the set has none). `blueprintHash` is the sha256 of the blueprint's JSON text,
so a reader can tell that the blueprint changed since the draw.

## 5. How to compile a project

1. Author the blueprint with mind-set and validate it with `mindset validate blueprint.json`.
2. `genesis_validateApplication` with the whole blueprint; repair until it is valid. While you
   work on one service, `genesis_validateService` with its fragment is the fast loop; finish with
   the whole blueprint.
3. **Author everything, validate everything, then compile once.** Each pushed
   service's added lines are charged (section 6). Compiling a service again after a
   dependency changes can add another charge. Compile `auth` first when the other services or
   your tests need its live shape.
4. Compile one service per `genesis_buildService` call, in the order `genesis_validateApplication`
   answered. Recompile `mcpbff`, `document` and `frontend` after the services they describe
   change.
5. Follow each job to its final status. Report, per service: status, added / deleted lines,
   files, deploy artifacts, and every failure with its code. A failed service does not stop the
   others; fix the cause (a blueprint fault: fix, validate, compile again; a compiler fault:
   report it with the job id and the exact error) and compile only that service again.
6. Bring each succeeded service home. A build with a target already put it in the user's
   repository (`repository.url`, `commitSha`): pull or clone it. Otherwise `genesis_deliverService`
   with its jobId writes the generated tree into `<project>/<codename>-<service>-service/` (section 7). If it answers
   `GENESIS_DELIVERY_NOT_ENABLED` (Genesis turned delivery off for the account), a successful dry
   run provides job results and a file inventory only: no checkout, archive or deploy files you can use locally.
   If the user already has the matching generated repositories, follow [run-locally.md](run-locally.md)
   and [testing.md](testing.md). Otherwise report the dry-run results and wait for an artifact-producing
   build before starting the run and test steps. Author custom code in the blueprint, as described in
   [custom-code.md](custom-code.md).

## 6. Dry run, credit and the overdraft rule

- **The account's plan decides.** Validation, builds and diagrams need a Genesis plan with API
  access; without it every one of them answers `402 GENESIS_ACCESS_REQUIRED`. When Genesis cannot
  check the plan it starts nothing: `503 GENESIS_RIGHTS_UNAVAILABLE`, try again in a minute.
- **Validation keeps working through a short outage of the plan check.** Validation spends no
  credit: when Genesis cannot check the plan (with an API key this includes the 503 that asks
  for a portal sign-in), a validate call of the same key that had a positive plan answer in the
  last 15 minutes is still answered, and says so
  (`accessCheck: { servedFrom: "recentAnswer", checkedAt, ageSeconds, graceSeconds, message }`).
  Builds and diagrams never are: they answer `503 GENESIS_RIGHTS_UNAVAILABLE` until the plan can
  be checked again. A plan without API access, or a sign-in the check refused, ends the window
  at once.
- **A dry run** (`dryRun: true`) generates and measures; nothing is written to any repository
  and nothing is charged. The job's `addedLines`, `deletedLines`, `files` and file list show
  what the build would write: against the empty base, or with a `target` against the user's
  repository as it is. A dry run, with or without a target, needs API access only, never credit:
  it builds even when the credit is used up. A build with a target and without `dryRun` pushes
  (section 7).
- **A build that pushes needs credit left:** otherwise
  `402 GENESIS_INSUFFICIENT_CREDIT` (`details`: `balance`, `creditLimit`, `usedCredits`), and the
  user tops up on the Genesis portal and builds again.
- **1 credit = 1000 added lines.** `tokens` on a job is its credit: its added lines / 1000, to 4
  decimals (2500 added lines = `2.5`). Only a pushed service is charged, by the added lines of its
  own diff. Every push is counted again, and the counts add up: compiling the same unchanged
  service twice costs nothing the second time (an empty diff), but every real change costs its
  added lines, including lines that overwrite your own edits of generated files. Deleted lines
  are not charged.
- **The runtime is never charged.** Every generated service carries the same Genesis runtime
  library (`src/common/` in a nodejs service, `mindbricks-common/` in a rust one). Its files are
  generated, pushed, listed in the manifest and delivered like any other, but their lines are not
  counted: the job's `addedLines`, `deletedLines`, `files`, file list and `tokens` leave them out,
  and the job shows them apart as `runtime` (`{ path, files, addedLines, deletedLines }`). A
  nodejs service that takes the runtime as the npm package (`runtimePackage`) carries no
  `src/common/` at all (its `runtime` counts 0 files). The AI providers manifest is not part of
  it: it is the service's own `src/ai-providers-manifest.ts`.
- **The overdraft rule:** for a build that pushes, Genesis checks the credit before the build and
  again before each further service of a build with several services. A service that started always finishes, so a build
  may go over the credit by at most one service; the services after it end `skipped` with
  `GENESIS_INSUFFICIENT_CREDIT`, the build ends `partial` and its `error` says why. Plan builds
  so a top-up does not land in the middle of a dependent set.
- A sign-in token that expires during a pushing build stops the services not started yet
  (`skipped`, `GENESIS_AUTH_EXPIRED`): use the API key for builds (section 3).
- **Diagrams never cost credit:** `POST /diagrams` charges nothing (it needs API access only), and
  the diagram file a document build writes (section 7) is not counted in its added lines.

## 7. Where the code goes

- **One repository per service**, named `<codename>-<service>-service`, in the user's own GitHub
  or GitLab account or group (connected in the Genesis portal).
- **Connect the account first.** The user connects GitHub or GitLab (gitlab.com or their own
  instance) in the Genesis portal. A build with a target uses that connection; Genesis keeps no
  git token. Without a connection the build is refused before it starts with
  `422 GENESIS_GIT_NOT_CONNECTED`; an expired or revoked one answers
  `422 GENESIS_GIT_RECONNECT_REQUIRED`. Both mean: the user (re)connects in the portal, then
  builds again. Use the API key for builds that push: a signed-in session can expire during a
  long build (`GENESIS_GIT_ACCESS_DENIED`).
- **Target:** `{ "provider": "github" | "gitlab", "namespace", "baseBranch"? }`.
  - GitHub: `namespace` is the user's own account or an organization; the repositories go
    straight into it.
  - GitLab: `namespace` is the user's own namespace or a group path (`acme/platform`). Under a
    group, Genesis creates a subgroup named after the codename and puts the repositories in it
    (`acme/platform/<codename>/<codename>-<service>-service`); in the user's own namespace they go
    straight into it.
  - A missing repository is created, private and empty. `baseBranch` defaults to the
    repository's default branch (`main` for a new one).
- **Direct push:** per service, Genesis fetches the base branch, compiles on top of it with the
  manifest rule below, and pushes ONE commit (author `Genesis`) straight to the base branch.
  The added and deleted lines of the job are that commit's, without the manifest. A service with
  nothing to change gets no commit: `repository.result` is `unchanged`, the lines are 0 and
  `commitSha` is the branch head as it was. Genesis never force-pushes: a branch that moved
  during the build, or a protected branch, answers `GENESIS_PUSH_REJECTED` on the job (build
  again, or pick another `baseBranch`). Pull-request mode (`push: "pr"`) is not available yet.
- **What the job says:** `commitSha` (the commit on the base branch that holds this job's code)
  and `repository`: `{ provider, namespace, fullPath, url, branch, created, result }`, `result`
  being `pushed`, `unchanged` or `measured` (a dry run). A lost git connection fails that service
  and every later one of the build with the same code; nothing is pushed for them.
- **Local delivery:** open to every Genesis account, with or without a target. A succeeded service
  job keeps its generated tree for 3 hours (deliver right after the build; after that the archive
  answers `410 GENESIS_ARCHIVE_EXPIRED` and the service is built again), and `genesis_deliverService` downloads it
  (`GET /jobs/:jobId/archive`, a short-lived link; the sha256 is checked) and applies it to the
  local service folder with the manifest rule below. It runs no git command: the user reviews
  and commits.
  - One local difference: a file that is no longer generated but that the user edited is kept and
    reported, not deleted.
  - Where Genesis turned delivery off for the account, `GENESIS_DELIVERY_NOT_ENABLED` answers and
    the build stays a dry run.
  - Genesis checks each archive before keeping it: one that does not unpack whole is not kept
    (the job answers `archive: { available: false, reason: "store-failed" }`). `GENESIS_ARCHIVE_INVALID` saying the archive is
    cut short (`Z_BUF_ERROR`) is an archive kept before that check: download it again and you get
    the same bytes, so build the service again and deliver the new job.
- **Your files are kept.** Each build writes `.genesis/manifest.json` (the files it generated).
  On the next build a file the previous manifest does not list is yours and survives; a generated
  file you edited is overwritten (and its lines are counted); a file no longer generated is
  removed. Everything under `service-files/` is always yours. The job's `manifest` summary counts
  each case.
- **Service files** (bytes the blueprint's service library refers to) live in your service
  repository under `service-files/`, not in Genesis. A push keeps them as they are; a build does
  not read them yet (the build log says so).
- **Diagrams:** a build of the `document` service also writes the project diagrams to
  `diagrams/diagrams.json` of that service (the job's `diagrams`: `{ path, count, valid }`). The
  file is generated and delivered like any other, but its lines are not counted. The board shows
  whichever set is newer, this one or the one `genesis_buildDiagrams` wrote.
- **Deploy artifacts:** `deployTargets` (`"docker-compose"`, `"railway"`, `"fly"`, `"render"`)
  writes `deploy/<target>/` into each service (generated files, counted like any other).
  Genesis never deploys: you, or the user's own tools, run the deploy with the
  user's own login. Commands per target: [deploy.md](deploy.md).

## 8. Failures at a glance

| Code | Status | Meaning, and what to do |
|---|---|---|
| `GENESIS_API_KEY_MISSING` | local | No key: pass the message on (it says how to set it). |
| `GENESIS_UNAUTHENTICATED`, `GENESIS_BAD_CREDENTIALS` | 401, 400 | The key was not accepted: the user sets the right one. |
| `GENESIS_ACCOUNT_REQUIRED` | 403 | A service credential was used; a user API key is needed. |
| `GENESIS_UNREACHABLE`, `GENESIS_TIMEOUT`, `GENESIS_BAD_RESPONSE` | local | The API did not answer properly. Say so; do not retry in a loop. A build retry reuses its key. |
| `GENESIS_RATE_LIMITED` | 429 | Validation or diagram budget spent: wait a minute. |
| `GENESIS_ACCESS_REQUIRED` | 402 | The account's Genesis plan has no API access: the user chooses a plan on the portal. |
| `GENESIS_INSUFFICIENT_CREDIT` | 402, on a job | A build that pushes, with no credit left (section 6; a dry run never gets it): the user tops up on the portal, then builds again. A `skipped` job carries it after a pushing build crossed the limit. |
| `GENESIS_RIGHTS_UNAVAILABLE` | 503, on a job | Genesis could not check the plan, so nothing (more) was started. Try again in a minute; with an API key the account may need one portal sign-in first (the message says so). A validate call within 15 minutes of a positive plan answer is still answered, with `accessCheck` (section 6). |
| `GENESIS_AUTH_EXPIRED` | 401, on a job | The sign-in expired while the plan was checked: sign in again or use the API key, and start again. |
| `GENESIS_NO_DIAGRAMS` | 422 | The blueprint is valid but has nothing to draw. |
| `GENESIS_BLUEPRINT_INVALID` | 422 | Fix the findings: the validate tools answer them at the top level (`errors`, `warningsByCode`, section 4.2); a build or a diagram call carries them in `error.details`. |
| `GENESIS_BLUEPRINT_UNREADABLE` | 422 | The blueprint could not be loaded at all: check its structure with `mindset validate`. |
| `GENESIS_BAD_ROOT` | 400 | `blueprint.root` of a fragment check takes `projectSettings` and / or `authentication` only, each an object, and goes with a fragment only (4.3). |
| `GENESIS_BAD_PREVIOUS` | 400 | `previous` must be the findings of an earlier validate answer (4.2). The tools send it themselves from `previousBlueprintHash`. |
| `GENESIS_BLUEPRINT_TOO_LARGE`, `GENESIS_PAYLOAD_TOO_LARGE` | local, 413 | Over the size limit. |
| `GENESIS_SERVICE_UNKNOWN`, `GENESIS_SERVICE_NOT_AVAILABLE` | 422 | Wrong service name, or panel / sdk. |
| `GENESIS_LANGUAGE_NOT_ALLOWED`, `GENESIS_LANGUAGE_NOT_SUPPORTED` | 422 | Use a language the API lists (today `nodejs` and `rust`). |
| `GENESIS_IDEMPOTENCY_CONFLICT` | 409 | The key belongs to another request: omit the key for a new build. |
| `GENESIS_TARGET_REQUIRED` | 422 | Send a `target` to push, or `dryRun: true`. |
| `GENESIS_BAD_TARGET`, `GENESIS_BAD_PUSH_MODE`, `GENESIS_BAD_DRY_RUN` | 400 | Fix the argument the message names. |
| `GENESIS_OPTION_NOT_AVAILABLE` | 422 | Pull-request mode is not open yet: push directly. |
| `GENESIS_GIT_NOT_CONNECTED`, `GENESIS_GIT_RECONNECT_REQUIRED` | 422 | The user connects (or reconnects) GitHub / GitLab in the Genesis portal, then builds again. |
| `GENESIS_GIT_ACCESS_DENIED` | 403 | The credential or the git account may not do this: use the API key; check the account's access to the repository. |
| `GENESIS_GIT_NAMESPACE_DENIED`, `GENESIS_GIT_NAMESPACE_NOT_FOUND` | 403, 422 | The account may not create repositories there, or the namespace does not exist: pick another `namespace`. |
| `GENESIS_PUSH_REJECTED` | on the job | The branch moved or is protected: build again, or use another `baseBranch`. |
| `GENESIS_GIT_SERVICE_UNAVAILABLE`, `GENESIS_GIT_PROVIDER_UNAVAILABLE`, `GENESIS_GIT_PROVIDER_ERROR` | 503, 502 | A temporary failure: say so, try again later. |
| `GENESIS_JOB_NOT_FOUND`, `GENESIS_BUILD_NOT_FOUND` | 404 | Wrong id, or another account's. |
| `GENESIS_SERVICE_BUILD_FAILED`, `GENESIS_BUILD_INTERRUPTED`, ... | on the job | See [compile-results.md](compile-results.md). |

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

## 10. Not available yet

Announced; do not call them, and say so when the user asks:

- reading the blueprint from a git repository (`repo` / `"blueprint": { "git": ... }`);
- pull-request mode (`push: "pr"`), and reading service files from the user's repositories;
- a usage endpoint (the balance and usage per build are on the Genesis portal).
