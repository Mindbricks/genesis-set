# Testing the generated services, section 10: Sample data

One section page of `testing.md`. The card [`../testing.md`](../testing.md) holds the checklist
as steps and one line per rule (ids `GTS10.<k>` for this page); this page holds the full text.
Read it when a step or a rule of the card sends you here, once per run. "Section N" in the text
names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page next
to the card.

## 10. Sample data: the committed seed

After testing, a stack is full of `test1`, `aaa` and half-finished flows. The seed is a written,
committed script that produces the opposite, a small image-carrying dataset that makes the product
legible. When tests dirty the data again, the cycle is "reset, seed", not a person doing it by
hand. It doubles as the cheapest end-to-end smoke test.

The seed is NOT the blueprint's `SeedData` pattern. `SeedData` upserts declared rows at service
startup, at database level, per data object, for reference and config rows. The sample-data seed is
post-test, cosmetic, cross-service, and goes through the public API so that validation, ownership,
derived fields, events and the search index all really turn.

### The five rules

1. **Public API only.** Every record is created with `fetch` against the service's API, never
   through the database. A database-level seed leaves search empty and events unfired.
2. **Idempotent and deterministic.** Every record carries a stable key in a natural field (slug,
   sku, email, name), and the script looks the record up before creating it (`ensure(kind, key,
   { find, create })`). A second run reports `created: 0`. Note the contrast with the suite, whose
   ids carry random suffixes so re-runs never collide: the seed uses stable keys so re-runs
   converge. If an object has no natural field for the key, put a recognisably stable value in a
   unique field and match on it; "create blindly" is how a seed stops being re-runnable.
3. **Seeded stock images, never drawn or generated.**
   - An image URL field gets `https://picsum.photos/seed/<stable-key>/<w>/<h>`: the seeded path
     keeps the same picture per record on every run. Never the unseeded `picsum.photos/<w>/<h>`.
   - An image stored as a bucket key (the create call takes a storage key, not a URL) gets the same
     seeded photo downloaded once, cached under `seed/images/` (commit the cache: a re-run needs no
     network), and uploaded through the product's own bucket upload route inside the record's
     `create()`.
   - Never draw images with code and never generate them with an image model: both cost more than
     a download and look worse.
   - For topical photos use a stock library whose licence allows commercial use without
     attribution (Unsplash, Pexels, Pixabay). Their search APIs need a free key: keep it in the
     environment only, never in the seed, and cache the downloads the same way. Avoid Wikimedia
     Commons unless every file's attribution travels with the picture.
4. **A real login.** The seed authenticates through the same public login the frontend uses,
   registers its demo users through the real register, verify, login chain and creates the tenant(s)
   it needs. On a multi-tenant project it sends the tenant codename header; copy the header name
   from the route list (`_api.json` carries it per endpoint) and the auth spec, never guess.
5. **Fail loud.** Any non-2xx stops the seed and names the API, the call and the payload. Nothing
   is swallowed or blind-retried. A red seed is a FINDING: triage it with the ladder of section 9
   before touching the seed.

### Where it lives, and what it reads first

- It is ONE self-contained script, `seed/seed-sample-data.mjs` in the same tests repo (`npm run
  seed`), with one README line on what it seeds, how to run it and the idempotence check.
- Self-contained: Node >= 18, built-ins only, no imports from `helpers/`, base URL from an
  environment variable, because it runs alone, in its own phase, long after the suite.
- Before filling it, read: the route lists of every service (routes are copied, never composed),
  the auth spec (roles, required register fields, tenant shape), the data model (which objects have
  states, which fields are images) and `procedures/pitfalls.md` (the verify chain with `secretCode`
  as a string, real-today dates, keep-parents-open).

### Filling the story

The data is cosmetic: a small story the UI can walk through, not a fixture dump.

- **Per service, per state.** Every meaningful state of every object the UI shows gets at least one
  record (a draft AND a published product; an open, a shipped AND a delivered order). Reach states
  through the PUBLIC transitions in a second pass: create everything open first, seed children
  while parents are open, then transition a few parents.
- **Plausible and coherent.** Real-looking names, sensible relations (the review is written by the
  customer whose order was delivered), prices and dates that could be true, anchored to the real
  today.
- **Enough volume:** roughly 5 to 15 records per primary object, at least one page where the
  frontend paginates, at least two distinct values for every field the UI filters on.
- **Images everywhere the UI shows one**, sized for the slot (card, hero, avatar).
- **A small, reusable cast:** one owner or staff actor and one or two customers, with stable
  seed-key emails and a deterministic demo password from the environment, so the second run logs in
  instead of registering and a person can log in AS a demo user. The super-admin credential is
  resolved at runtime only (section 5) and never appears in the committed file.
- Use reserved non-deliverable addresses for demo users (`.invalid`, `.test`, `.example`,
  `example.com`) so no real provider ever receives a demo message.

### Running and verifying

```
cd tests
BASE=<your stack url> node seed/seed-sample-data.mjs                     # seed (idempotent)
BASE=<your stack url> node seed/seed-sample-data.mjs --expect-existing   # the twice-run check
```

(Name the base-URL variable whatever your `config.mjs` uses; keep it the same in both files.)

- The stack must be up and healthy first (`/health`; [run-locally.md](../run-locally.md)).
- First run: expect `created: N, existing: 0` and a dataset a person can navigate.
- Second run straight after: `--expect-existing` exits non-zero if ANYTHING was created. That is
  the acceptance check for idempotence; run it every time the seed changes.
- Seeding never deletes. To start clean, drop your local stack's data volumes and bring the stack
  up again (the generated services re-seed the bootstrap super-admin and every blueprint `seedData`
  row at boot), check you can log in as super-admin, then seed. A seed on top of test data without
  a reset is allowed but said out loud in the run report: the dataset is additive.
- Never delete rows by hand to "help": the database and the search index must keep agreeing. To
  remove one row, use the product's own delete or archive API; if the object has none, that is a
  blueprint gap to fix there.
- After a payment-bearing seed step, provision plans and webhooks first as described in
  `genesis/procedures/howto-subscription.md`.
- Verify by read-back, not by the exit code: count rows per service in the database and compare
  with what the API lists, and check the search index moved with the database (database up and
  index flat means the seed wrote past the search layer: a finding, never something to seed over).
  Put the counts in the report as numbers.

### Seeding a shared stage

Only when the owner asks, after a stage deploy, and never as an automatic step:

- Confirm the base URL with the owner before the first call. No reset, ever; the seed stays
  additive and idempotent.
- Catalog only: definition data (categories, products, brands, settings). Anything bound to a user
  (orders, carts, reviews, profiles) is skipped and named in the report; no demo end users are
  registered, because stage runs live verification and codes never ride the answer.
- A multi-tenant catalog lives inside a tenant, so write it as an owner of ONE example tenant,
  reusing it when it exists. Payment steps run only when the stage payment provider holds
  test-mode keys; otherwise skip them with the reason.
- Read back every created record through the public API and fail loud on one that is missing.
