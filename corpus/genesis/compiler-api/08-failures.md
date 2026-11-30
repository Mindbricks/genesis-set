# The Genesis Compiler API, section 8: Failures at a glance

One section page of `compiler-api.md`. The card [`../compiler-api.md`](../compiler-api.md) holds
the call order and one line per rule (ids `GCA8.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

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
| `GENESIS_SERVICE_BUILD_FAILED`, `GENESIS_BUILD_INTERRUPTED`, ... | on the job | See [compile-results.md](../compile-results.md). |
