# The Genesis Compiler API

> **Where the code goes** (section 7): a build with a `target` pushes each service to the user's
> own GitHub or GitLab repository (connected in the Genesis portal); a dry run generates and
> measures without writing anywhere. `genesis_deliverService` brings a succeeded service build to
> this machine either way; delivery is open to every Genesis account. Do not tell a user a validation or a build ran when you did not see its answer, and
> do not invent one: when a call answers `GENESIS_UNREACHABLE`, say the API could not be
> reached and stop.

**This file is the card.** It holds the call order, the tool arguments, the failure codes with
their action, and every rule as an id (`GCA<section>.<k>`) and one line. Each section's full text is
a page in `compiler-api/` next to this file. Read the card once; open a page when a step or a rule
needs its detail (a field, a code, a shape), each page at most once per run.

| Page | Open it when |
|---|---|
| [`01`](compiler-api/01-what-genesis-generates.md) | which services a build makes |
| [`02`](compiler-api/02-identity.md) | codename, project id |
| [`03`](compiler-api/03-setup.md) | install, the API key, the API base |
| [`04a`](compiler-api/04a-validate-tools.md) | the source, a validate answer, delta answers |
| [`04b`](compiler-api/04b-build-tools.md) | build options, a job, the build list, diagrams |
| [`05`](compiler-api/05-how-to-compile.md) | the whole compile procedure |
| [`06`](compiler-api/06-credit.md) | dry run, credit, the overdraft rule |
| [`07`](compiler-api/07-where-the-code-goes.md) | target, push, delivery, your files |
| [`08`](compiler-api/08-failures.md) | a code the table below does not name |
| [`09`](compiler-api/09-rest-surface.md) | CI or a script calls the REST API |
| [`10`](compiler-api/10-not-available-yet.md) | the user asks for an announced feature |

## The call order

1. `mindset validate blueprint.json` clean.
2. `genesis_validateApplication` on the whole blueprint until `valid` (the fast loop:
   `genesis_validateService` with `fragmentPath` + `rootPath`).
3. All services authored and valid: compile once.
4. `genesis_buildService`, one service per call, in the answered order.
5. `genesis_getServiceBuild` on each `jobId` to a final status; report each service.
6. Bring each succeeded service home; `genesis_buildDiagrams` after a blueprint change.

| Tool | Arguments (source: `blueprintPath`, `fragmentPath` or `repo`) |
|---|---|
| `genesis_validateApplication` | source, `language`, `services`, `errorsOffset`/`errorsLimit`, `includeWarnings`, `previousBlueprintHash` |
| `genesis_validateService` | `serviceName`, source, `rootPath`, the same view arguments, `includeNotChecked` |
| `genesis_buildService` | `serviceName`, source, `target`, `dryRun`, `deployTargets`, `language`, `buildOptions`, `idempotencyKey` |
| `genesis_getServiceBuild` | `jobId`, `includeFiles` (`filesPrefix`/`filesOffset`/`filesLimit`), `includeLog` |
| `genesis_getBuilds` | `codename`, `status`, `serviceName`, `since`/`until`, `limit`, `cursor` |
| `genesis_deliverService`, `genesis_buildDiagrams` | `jobId`; source (default `blueprint.json`) |

| Code | Action |
|---|---|
| `GENESIS_UNREACHABLE`, `GENESIS_TIMEOUT` | say the API did not answer; stop, no loop |
| `GENESIS_API_KEY_MISSING`, `GENESIS_UNAUTHENTICATED` | pass the message on; the user sets the key |
| `GENESIS_ACCESS_REQUIRED`, `GENESIS_INSUFFICIENT_CREDIT` | the user picks a plan, or tops up |
| `GENESIS_RIGHTS_UNAVAILABLE`, `GENESIS_RATE_LIMITED` | wait a minute |
| `GENESIS_BLUEPRINT_INVALID` | fix the findings, validate again |
| `GENESIS_GIT_NOT_CONNECTED`, `GENESIS_GIT_RECONNECT_REQUIRED` | the user (re)connects git in the portal |
| `GENESIS_DELIVERY_NOT_ENABLED` | dry-run results only (GCA5.4) |
| `GENESIS_UNKNOWN_DEPLOY_TARGET` | one of `details.allowed` |

## Rules (id and one line; the page holds the full text)

### 1. What Genesis generates: [`01-what-genesis-generates.md`](compiler-api/01-what-genesis-generates.md)

- **GCA1.1 Services.** Every one of the blueprint plus `mcpbff`, `document`, `frontend`; never `panel` / `sdk`.

### 2. Identity: [`02-identity.md`](compiler-api/02-identity.md)

- **GCA2.1 Codename and id.** `basicSettings.name`, chosen once; a stable project id. No binding file.

### 3. Setup: [`03-setup.md`](compiler-api/03-setup.md)

- **GCA3.1 Install.** `genesis install`, then restart the agent; `genesis doctor`.
- **GCA3.2 The key.** Portal keys page; `GENESIS_API_KEY`, `genesis config set-key` or `genesis_requestKey`.
- **GCA3.3 Never in the chat.** Nor in a file; never printed.
- **GCA3.4 API key for builds.** A sign-in token expires mid-build.

### 4a. Source and validate: [`04a-validate-tools.md`](compiler-api/04a-validate-tools.md)

- **GCA4.1 Report the code.** A failure is `{ error: { code, message, details } }`.
- **GCA4.2 One source.** An absolute `blueprintPath`; an unknown argument: `GENESIS_BAD_ARGUMENTS`.
- **GCA4.3 Build order.** The valid answer's `services`.
- **GCA4.4 Corpus warning.** The local corpus is older: the user runs `mindset update`.
- **GCA4.5 Compact view.** First 50 errors, `errorCodes`, `warningsByCode`.
- **GCA4.6 No loop.** `429`: wait a minute.
- **GCA4.7 Delta answers.** `previousBlueprintHash`: only NEW findings + `delta`.
- **GCA4.8 Unknown hash.** Full answer + `deltaNote`.
- **GCA4.9 Warnings.** Fix one or record why it stays.
- **GCA4.10 Fragment.** `notChecked` is not a pass; `rootPath` judges roles and providers.

### 4b. Build, job, diagrams: [`04b-build-tools.md`](compiler-api/04b-build-tools.md)

- **GCA4.11 Build options.** Nodejs only; default strips comments, no unit tests.
- **GCA4.12 Target pushes.** No target: `dryRun` defaults to true.
- **GCA4.13 Idempotency.** A lost answer: the SAME `idempotencyKey` again.
- **GCA4.14 Poll.** 5 s, 10 s, then 30 s to a final status; never report an unseen end.
- **GCA4.15 Job detail.** `includeFiles` / `includeLog` once final.
- **GCA4.16 Build list.** Finds a lost `jobId`.
- **GCA4.17 Diagrams.** Free; rerun after a change; the board shows them.

### 5. How to compile a project: [`05-how-to-compile.md`](compiler-api/05-how-to-compile.md)

- **GCA5.1 Compile once.** Every pushed line is charged; `auth` first.
- **GCA5.2 Recompile.** `mcpbff`, `document`, `frontend` after a change.
- **GCA5.3 Per service.** A failure stops only that service: route it, rebuild it.
- **GCA5.4 Delivery.** A target: pull; else `genesis_deliverService`; off: report the dry run.

### 6. Credit: [`06-credit.md`](compiler-api/06-credit.md)

- **GCA6.1 Plan.** No API access: `402 GENESIS_ACCESS_REQUIRED`.
- **GCA6.2 Dry run.** Free, writes nothing, needs no credit.
- **GCA6.3 1 credit = 1000 added lines.** Of a push; deleted lines and the runtime free.
- **GCA6.4 Overdraft.** One service over at most; the rest `skipped`.

### 7. Where the code goes: [`07-where-the-code-goes.md`](compiler-api/07-where-the-code-goes.md)

- **GCA7.1 One repo per service.** In the user's connected git account.
- **GCA7.2 Direct push.** One commit, never forced: `GENESIS_PUSH_REJECTED`.
- **GCA7.3 Local delivery.** Within 3 h; runs no git command.
- **GCA7.4 Your files.** Kept; an edited generated file is overwritten.
- **GCA7.5 Deploy artifacts.** `deploy/<target>/`; Genesis never deploys.

### 8. Failures: [`08-failures.md`](compiler-api/08-failures.md)

- **GCA8.1 Every code.** With its action.

### 9. REST: [`09-rest-surface.md`](compiler-api/09-rest-surface.md)

- **GCA9.1 REST.** Under `/genesis/compiler/v1`, bearer key.

### 10. Not available yet: [`10-not-available-yet.md`](compiler-api/10-not-available-yet.md)

- **GCA10.1 Announced.** `repo`, `push: "pr"`, usage: say so.
