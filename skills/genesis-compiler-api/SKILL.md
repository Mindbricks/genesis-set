---
name: genesis-compiler-api
description: PRE-RELEASE. Compile a validated OpenAPPL blueprint into service code with the Genesis Compiler API through the genesis_* MCP tools (genesis_validateApplication, genesis_validateService, genesis_buildService, genesis_getServiceBuild, genesis_getBuilds), follow each service build and report what it produced, and draw the project diagrams (genesis_buildDiagrams). Use it after the blueprint is written and validated with mind-set, when the user wants generated code, deploy files, the status of a build, or the architecture, data model or event flow diagrams of the blueprint. Do not use it to design or write the blueprint (the mind-set openappl-blueprint-* skills), to run or test the generated services (genesis-run-and-test) or to deploy them (genesis-deploy).
---

# Genesis Compiler API

> **A build with a `target` pushes** each service to the user's own GitHub / GitLab repository
> (connected in the Genesis portal); without one it is a dry run. `genesis_deliverService` brings
> a succeeded service build to this machine; delivery is open to every Genesis account. When a
> tool answers `GENESIS_UNREACHABLE`, say so plainly and stop: never claim a validation or a
> build happened.

The guide is `{{CORPUS}}/genesis/compiler-api.md`. Read it fully before the first call. Reading a
service build's result is `{{CORPUS}}/genesis/compile-results.md`.

## Before you call

1. The blueprint is written and validated with mind-set (the openappl-blueprint-authoring skill
   and `mindset validate blueprint.json`, schema `{{MIND_SET}}/openappl.json`). Follow the
   mind-set procedure `{{MIND_SET}}/procedures/project-lifecycle.md` with its Genesis additions
   `{{CORPUS}}/genesis/procedures/project-lifecycle.md`.
2. Identity is the blueprint's: the codename is `projectSettings.basicSettings.name`; a new
   blueprint gets a stable project id (a UUID) once. Write no binding file or other compiler file
   into the project folder.
3. The `genesis_*` tools are there (the MCP server `genesis`; `genesis install` registers it,
   then restart the agent). A call that answers `GENESIS_API_KEY_MISSING` carries the message that
   tells the user where to create the key (the Genesis portal's API keys page) and how to set it
   (`GENESIS_API_KEY`, or `genesis config set-key` in their own terminal): pass it on. The
   easiest way for the user is the local key page: `genesis_requestKey` with
   `name: "genesis-api-key"` answers its link; then check `genesis_listKeys`. Never ask for the key
   in the chat, never write it into a file, never print it.
4. In a genesis project (`genesis init` made it), the user follows the work on the project board:
   `genesis_openBoard` gives its link (the user opens it with `genesis board`). Offer it when a
   build finishes or the user asks where to see the project.

## The calls

1. `genesis_validateApplication` with `blueprintPath` (absolute). Fix every error, judge every
   warning: a valid answer carries its `warnings` too (record each one you keep in the mind-set
   warnings ledger). While iterating on one service, `genesis_validateService` with `fragmentPath` is the
   fast loop; add `rootPath` (the blueprint file, or a file with its `projectSettings` and
   `authentication`) so roles, user properties and providers are judged too. `notChecked` is not
   a pass, so finish with the whole blueprint.
   Both answers are compact: the first 50 errors in full (`errorsTotal`; `errorsOffset` pages the
   rest, `errorCodes` counts every code), warnings grouped by code (`warningsByCode`, with the
   first 5 paths of each) and `notChecked` grouped by context (`notCheckedByContext`). Fix by
   code; ask for `includeWarnings: true` / `includeNotChecked: true` only when you need every path.
   On the next round pass the `blueprintHash` of your last answer as `previousBlueprintHash`: the
   answer then lists only the new findings, with `delta` (the resolved ones and the unchanged
   counts), so a warning you already judged is not read again.
   A `corpusWarning` (once per session) says the local mind-set corpus is older than the
   compiler's `openapplVersion`: tell the user to run `mindset update` before more authoring.
2. Author everything and validate everything first, then compile each service once. A dry run
   needs no credit; a pushed service is charged 1 credit per 1000 added lines (`tokens` on a job
   is its credit; the runtime library is never charged and shows apart as `runtime`). Compile `auth` first when the others or the tests need it. Builds use the API
   key: a sign-in token can expire mid-build.
3. `genesis_buildService` per service, with `deployTargets` when the user wants deploy files.
   Keep the returned `idempotencyKey`; after a lost answer, call again with the same key and the
   same arguments (never a second build).
   - **What the code carries:** a nodejs build strips the comments of `src/**/*.ts`, ships no
     unit tests (`npm test` passes with none) and takes the runtime as the npm package
     `@mindbricks/genesis-common` at one exact version (no `src/common/`) by default. Pass
     `buildOptions: { stripComments: false }`, `{ includeUnitTests: true }` or
     `{ runtimePackage: false }` (copy the runtime into `src/common/`) only when the user wants
     the comments, the tests or the copy; another language takes no `buildOptions`. A job whose
     `runtimeMode` is `copy` with a reason copied the runtime because no published version
     matched: the service is complete, nothing to fix.
   - **Where the code goes:** ask the user once whether to push to their GitHub or GitLab, and
     where (`target: { provider, namespace, baseBranch? }`: their account, an organization or a
     GitLab group). A push writes one commit per changed service straight to the base branch of
     `<codename>-<service>-service`, creating the repository if needed; confirm the target with
     the user before the first push. Without a target the build is a dry run. `dryRun: true` with
     a target shows what a push would change and writes nothing.
   - `GENESIS_GIT_NOT_CONNECTED` / `GENESIS_GIT_RECONNECT_REQUIRED`: the user connects (or
     reconnects) the account in the Genesis portal; then build again. Never ask for a git token.
4. `genesis_getServiceBuild` with the `jobId`: 5 s, 10 s, then every 30 s, until `succeeded`,
   `failed`, `cancelled` or `skipped`. Never report a build you did not see finish. The answer is
   compact: `fileSummary` (count, lines, the top folders) instead of the file list, and the last
   10 log lines of a succeeded job. Ask for more only when you need it: `includeFiles: true`
   with `filesPrefix` / `filesOffset` / `filesLimit` (default 200) pages the list, `includeLog:
   true` gives the whole log tail (a failed job always has it).
   `402 GENESIS_ACCESS_REQUIRED` / `GENESIS_INSUFFICIENT_CREDIT` are the account's plan: tell the
   user to choose a plan or top up on the Genesis portal; never retry them in a loop.
5. Report per service: status, added / deleted lines, files, deploy artifacts, every error code,
   and for a push the repository `url`, `result` (`pushed` / `unchanged`) and `commitSha`.
   A failure is a blueprint fault (fix, validate, compile that service again) or a compiler fault
   (report it with the job id and the exact error).
6. `genesis_getBuilds` finds earlier builds and their job ids (filter by `codename`).
7. A pushed service is in the user's repository: pull or clone it there. Otherwise deliver
   each succeeded service: `genesis_deliverService` with its jobId (first with
   `dryRun: true` when the service folder already holds work, to show the user the plan). Then
   start the run-and-test skill. If it answers `GENESIS_DELIVERY_NOT_ENABLED` (Genesis turned
   delivery off for the account), a successful dry run provides a report and inventory only;
   say so and stop there.

## The diagrams

`genesis_buildDiagrams` draws every diagram of the blueprint (architecture, data model, event
flow, and every diagram they open) into `diagrams/diagrams.json` of the project. It is free and
needs no build: use it when the user wants to see the design, after the blueprint validates, and
again after each blueprint change (the board flags a set drawn from an older blueprint). Its
answer is a summary; point the user at the board's Diagrams tab (`genesis_openBoard`) instead of
pasting Mermaid into the chat. A build of the `document` service carries the same set. The
guide's section 4.7 describes the file.

## Not available yet

Reading the blueprint from git (`repo`), pull-request mode (`push: "pr"`) and a usage endpoint:
the guide's section 10. Do not call them; say so when asked.
