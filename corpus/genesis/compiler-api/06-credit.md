# The Genesis Compiler API, section 6: Dry run, credit and the overdraft rule

One section page of `compiler-api.md`. The card [`../compiler-api.md`](../compiler-api.md) holds
the call order and one line per rule (ids `GCA6.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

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
