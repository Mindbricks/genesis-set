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

For: validating and compiling a mind-set blueprint, following each service build, delivering it,
drawing the diagrams. Not for: writing the blueprint (mind-set), running or testing the services
(genesis-run-and-test), deploying them (genesis-deploy).

## Documents

- Read `{{MIND_SET}}/guides/core-rules.md` once; the rules below are cited by id.
- The card `{{CORPUS}}/genesis/compiler-api.md`: read it fully before the first call. It holds the
  call order, the arguments of every tool and the failure codes. Its pages
  (`{{CORPUS}}/genesis/compiler-api/`) on demand, each once per run (CR22).
- A build's result: `{{CORPUS}}/genesis/compile-results.md`.
- The lifecycle: `{{MIND_SET}}/procedures/project-lifecycle.md` with its Genesis additions
  `{{CORPUS}}/genesis/procedures/project-lifecycle.md`; the schema `{{MIND_SET}}/openappl.json`.

## Steps

1. **Before the first call.** The blueprint is valid for mind-set (openappl-blueprint-authoring,
   `mindset validate blueprint.json`). Identity is the blueprint's (GCA2.1): write no binding
   file. The `genesis_*` tools are loaded (GCA3.1).
2. **The key.** `GENESIS_API_KEY_MISSING` carries the message that says where to create the key
   and how to set it (`GENESIS_API_KEY`, or `genesis config set-key` in the user's own terminal):
   pass it on. The easiest way is `genesis_requestKey` with
   `name: "genesis-api-key"` (give the user its link), then `genesis_listKeys` (GCA3.2, GCA3.4).
   Never in the chat, a file or the output (GCA3.3, CR19).
3. **Validate** with `genesis_validateApplication`, then the fragment loop with
   `genesis_validateService` (GCA4.1 to GCA4.10): pass `previousBlueprintHash` from the second
   round on (GCA4.7), judge every warning into the warnings ledger (GCA4.9, CR14), act on a
   `corpusWarning` (GCA4.4).
4. **Compile once** (GCA5.1, GCA6.1 to GCA6.4): `genesis_buildService` per service in the answered
   order. Ask the user once whether and where to push, and confirm the `target` before the first
   push (GCA4.12, GCA7.1, GCA7.2). `GENESIS_GIT_NOT_CONNECTED` / `GENESIS_GIT_RECONNECT_REQUIRED`:
   the user connects git in the portal; never ask for a git token. `buildOptions` only when the
   user wants comments, tests or the runtime copy (GCA4.11); a job with `runtimeMode: copy` is
   complete. Keep the `idempotencyKey` (GCA4.13).
5. **Follow** each `jobId` with `genesis_getServiceBuild` (GCA4.14, GCA4.15).
   `402 GENESIS_ACCESS_REQUIRED` / `GENESIS_INSUFFICIENT_CREDIT`: the user chooses a plan or tops
   up on the portal; never retry them in a loop. `genesis_getBuilds` finds a lost job (GCA4.16).
6. **Report** per service (GCA5.3): status, lines, files, deploy artifacts, every error code, and
   for a push `url`, `result`, `commitSha`. Route each failure (CR16).
7. **Bring it home** (GCA5.4): a pushed service is pulled; otherwise `genesis_deliverService`
   (first with `dryRun: true` when the folder holds work). `GENESIS_DELIVERY_NOT_ENABLED`: say a
   dry run gives a report only, and stop. Then hand over to genesis-run-and-test.
8. **Diagrams** with `genesis_buildDiagrams` when the user wants to see the design and after each
   blueprint change (GCA4.17); point at the board's Diagrams tab (`genesis_openBoard`), never
   paste Mermaid. In a genesis project offer the board when a build finishes.

Not available yet: `repo`, `push: "pr"`, a usage endpoint (GCA10.1). Say so when asked.

## Done when

Every service of the answered order has a final job status you saw, is reported with its codes,
and each succeeded one is pulled or delivered (or the dry-run limit was said).
