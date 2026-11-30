# Testing the generated services, section 3: Scaffold, then fill

One section page of `testing.md`. The card [`../testing.md`](../testing.md) holds the checklist
as steps and one line per rule (ids `GTS3.<k>` for this page); this page holds the full text.
Read it when a step or a rule of the card sends you here, once per run. "Section N" in the text
names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page next
to the card.

## 3. Scaffold, then fill

Never author the whole suite in one output. The order follows what each piece reads:

1. **Route list.** For every service (system services too), copy the route rows from `_api.json`
   into `inventory/<service>.json` next to the blueprint's API names. The dump is stale after any
   rebuild of that service: refresh it before you gate again.
2. **Helpers once, then `auth.flow.mjs`.** Every other flow gets its sessions from it. Run it
   alone (`node tests/auth.flow.mjs`) until the identity bootstrap of section 5 is green.
3. **One flow per service in dependency order** (catalog before order before review; bff and
   notification last). Per API: read the route row, write the case (fixtures, one call, one
   observable assertion), run that flow, fix, next API. Kafka-only, cron-only, internal-only and
   machine-only rows are driven through the test transport of section 7, not skipped.
4. **`node tests/run-all.mjs`**, then **`node tests/coverage-gate.mjs`**. The gate's MISSING list
   is the fill queue; the loop ends at `GATE: PASS`.

Every case has one shape: get a session (`ctx.customer()`, `ctx.staff()`, `ctx.superAdmin()`),
get the fixture it needs, make ONE call, assert the status and the one thing the API promises
(an `id` in the list rows, a transition's resulting state, a 403 for the wrong role on a
role-gated API).

### A 2xx is not the whole verdict on a write

A create, update or delete whose row committed but whose post-write actions did not all
complete answers `200` / `201` WITH an `actionFailures: [{ action, error, retryable?, errorCode?, outbox? }]`
member. So:

- Every write case asserts `body.actionFailures === undefined` next to the status; do it once in
  the helper that reads a single-item body.
- When it is present, **the row exists. Never re-run a create to "retry" it**: that makes a second
  row (one pilot stranded 17 that way). The case fails, naming each `action` and `error`; triage
  reads the named action, not the status.
- `outbox: "queued"` (a dropped event the service republishes itself) is the one entry a case may
  tolerate, and only when it asserts nothing downstream of that event.
- `errorCode: "ACTION_NOT_RUN"` entries are consequences: fix the first entry and they go away.

### An approval-gated API answers `403 APPROVAL_REQUIRED` first

An API whose blueprint sets `authOptions.requireApproval` answers its first call with `403` and
`errorCode: "APPROVAL_REQUIRED"`, sends a one-time code to the caller's verified email or mobile,
and runs only when the SAME request (same parameters, same user) is repeated with the headers
`api-approval-id` and `api-approval-code`. That is a step, never a red.

The challenge is in the problem body's `errors` member: `{ approvalId, channel, codeIndex,
expireTime, expiresAt, actionName, actionDescription }`, plus `secretCode` only where the service
runs in a dev-like environment (the dev slot). On stage and prod the code is never echoed.

Keep one helper, `approvedCall(method, url, body, token)`:

1. Make the call. Anything other than `403` + `APPROVAL_REQUIRED` is returned as is.
2. On the challenge, read `errors.approvalId` and `errors.secretCode`. With no `secretCode`, assert
   the challenge shape and throw `SkipError('ENVIRONMENT: approval code not echoed on <env> - the challenge is the evidence')`.
   Never guess a code.
3. Repeat the identical call with the two headers and return that response, plus the challenge
   facts for the case to assert on.

A case on such an API asserts both legs: the first answer was the challenge, and the retry is the
API's normal success. Never widen a status set to `[200, 403]`; never retry with changed
parameters (that is `403 APPROVAL_INVALID` by design, worth one negative case). The other answers:

| Answer | Meaning |
|---|---|
| `403 APPROVAL_INVALID` | wrong, used or expired code, or changed input; the approval is gone after 5 attempts |
| `429 APPROVAL_RESEND_WINDOW` | a code for a different input went out under a minute ago: wait, or finish the first approval |
| `403 APPROVAL_NOT_AVAILABLE` | the actor has no verified email or mobile: an identity finding, like `BLOCKED-IDENTITY` |

Send an idempotency key unchanged on both legs.
