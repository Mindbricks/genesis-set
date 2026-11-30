# The Genesis Compiler API, section 4a: The tools: the source and the validate tools (4, 4.1-4.3)

One section page of `compiler-api.md`. The card [`../compiler-api.md`](../compiler-api.md) holds
the call order and one line per rule (ids `GCA4.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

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
