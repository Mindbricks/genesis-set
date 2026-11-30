# The Genesis Compiler API, section 7: Where the code goes

One section page of `compiler-api.md`. The card [`../compiler-api.md`](../compiler-api.md) holds
the call order and one line per rule (ids `GCA7.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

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
  user's own login. Commands per target: [deploy.md](../deploy.md).
