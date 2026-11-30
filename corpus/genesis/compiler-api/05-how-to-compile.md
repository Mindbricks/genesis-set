# The Genesis Compiler API, section 5: How to compile a project

One section page of `compiler-api.md`. The card [`../compiler-api.md`](../compiler-api.md) holds
the call order and one line per rule (ids `GCA5.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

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
   If the user already has the matching generated repositories, follow [run-locally.md](../run-locally.md)
   and [testing.md](../testing.md). Otherwise report the dry-run results and wait for an artifact-producing
   build before starting the run and test steps. Author custom code in the blueprint, as described in
   [custom-code.md](../custom-code.md).
