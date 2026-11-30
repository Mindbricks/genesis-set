# The Genesis Compiler API, section 4b: The tools: build, job, builds, diagrams (4.4-4.7)

One section page of `compiler-api.md`. The card [`../compiler-api.md`](../compiler-api.md) holds
the call order and one line per rule (ids `GCA4.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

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
field and each failure: [compile-results.md](../compile-results.md).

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
