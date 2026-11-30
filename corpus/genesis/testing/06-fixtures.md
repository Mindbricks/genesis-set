# Testing the generated services, section 6: Fixtures across services

One section page of `testing.md`. The card [`../testing.md`](../testing.md) holds the checklist
as steps and one line per rule (ids `GTS6.<k>` for this page); this page holds the full text.
Read it when a step or a rule of the card sends you here, once per run. "Section N" in the text
names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page next
to the card.

## 6. Fixtures across services

Fixtures are built THROUGH the APIs, once per process, as a chain that mirrors the product's own
flow, for example: staff creates a category and a published product with stock, then the customer
checks out and pays, then staff ships and delivers, then the customer writes the review.

- **`once()` memoises the rejection too, classified.** A memo helper that caches only success
  re-runs a permanently blocked fixture for every case that asks for it (one pilot lane burned
  16 cases x 2 throwaway users x ~15 s on one blocked checkout, another left 17 stranded
  rows). Cache the ERROR OBJECT of a permanent failure, so the second caller sees the same
  evidence; never cache a transient one.

  | Class | Tell | Memo |
  |---|---|---|
  | permanent | a `SkipError`; a 4xx about the request or the actor (401, 403, 404 on an advertised route, a validation 422); a precondition the suite cannot create | cache the rejection |
  | transient | a 5xx, a network error, a 429, a not-ready state the fixture polls for | do not memoise; the next caller retries |

- **A fixture failure is a real failure.** It throws with `brief(res)` and the cases that need it
  fail; only a classified skip (section 8) turns it into a skip.
- **Keep parents open until the children exist** (`procedures/pitfalls.md`). Destructive cases
  (cancel, refund, reject) get a fresh fixture, never the shared one. A state-shaped 422 means
  "pick another open parent", not "reopen".
- **Fixtures carry their evidence** (for a paid order, each payment call's status and body), so a
  red downstream can be read without re-running.
- **Restate the precondition before reusing a fixture** in another service: the same-shape failure
  in review (no delivered fact for THIS user and product) has a different root than in order.

### Mock payment discipline

The suite never sends card data, not a real card, not a "test card number": the mock adapter needs
none, and a payment-method API that stores or echoes such fields is a security finding.
The payment ladders are in `genesis/procedures/howto-payment-flow.md` and
`genesis/procedures/howto-subscription.md`; the test
discipline on top of them:

1. **Probe first, once per run:** `GET /<order-service>-api/v1/payments/mock-status` (or the same
   path on your service address). For your provider's row, `mock: true` with `transport: "present"`
   is the expected answer when the provider keys are blank. **`mock: false` means the service is
   bound to live credentials: stop and do not run the paid chain.** `transport: "absent"` (the row
   is also in the top-level `blocking[]`) is the one case where the paid chain is unrunnable.
2. **Path A** (the customer's product path): `PATCH /v1/startorderpayment/:orderId`, then
   `POST /v1/ordermockauthenticate/:orderId` (no body). Copy both routes from your own route list;
   the names here belong to one pilot's blueprint.
3. **Path B** (operator fallback): `POST /v1/payments/admin/simulate-capture/order/:orderId` as
   super-admin. A staff session answers `403 OPERATOR_REQUIRED`; do not grant the capability to
   the test role to make it pass. It needs the payment ticket Path A creates (else 404 "no payment
   ticket"). It answers whenever the probe says `mock: true` on a non-production slot, blank keys
   included (no `CREDENTIAL_MODE` line to set by hand). Live keys answer `404` (`reason:
   "key-mode-live"`) and a production slot `404` (`reason: "production"`), whatever the mock says;
   real sandbox test keys without the mock answer `409 SIMULATE_CAPTURE_REAL_PROVIDER` (capture
   those through the provider's own sandbox checkout).
   **A stray capture of an earlier attempt** (the paid-twice / refund-review case): once the order's
   first attempt has ended without a capture (its payment reads `failed` or `canceled`), start
   the order again. The restart cancels the old payment at the mock (Stripe) and lists it in the
   ticket's `metadata.retiredAttempts`; read the old id there (`GET .../paymentbyorderid/:orderId`
   as super-admin). Then call Path B with body `{ "paymentId": "<the old payment id>" }`.
   Only an id the ticket lists there is admitted (`409 SIMULATE_CAPTURE_NOT_RETIRED` otherwise). The
   answer carries `retiredAttempt: true` and `ticketStatus`: the order's payment reads
   `captured_after_cancel` (not paid), or, when the new attempt already paid the order, stays
   `success` with the capture listed under `metadata.retiredAttemptCaptures` (the one to refund).
   Assert that no paid-side effect ran for it.
4. **Poll the order** (a handful of 1.5 s reads) until its status leaves the pending family, and
   assert on the ORDER's state, not on the payment call's 200.
5. **Read `transport`, not the brand.** `mock: true` says the credentials are blank; `transport`
   says whether the mock path answers. Only a brand whose row says `absent` makes the fixture
   throw a `SkipError` at the payment step, so every dependent case records the same reason.
