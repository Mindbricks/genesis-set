# Testing the generated services, section 1: What the suite is

One section page of `testing.md`. The card [`../testing.md`](../testing.md) holds the checklist
as steps and one line per rule (ids `GTS1.<k>` for this page); this page holds the full text.
Read it when a step or a rule of the card sends you here, once per run. "Section N" in the text
names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page next
to the card.

## 1. What the suite is

- Plain Node (>= 20) ES modules under `tests/` in a repo you own (for example
  `<codename>-tests`). No test framework, no dependencies.
- It drives the public HTTP surface the way a client does: real registration and login, real
  fixtures built through the APIs, one observable assertion per designer API.
- It is not a unit test of generated code, and it never writes rows straight into the database.
  A row the API could not have created proves nothing and pollutes later cases.
- It proves: every designer API has a case that passed, or a skip with a stated reason, and the
  number of APIs with neither is zero. Completeness comes from a script, never from your own claim.

Layout:

```
tests/
  helpers/config.mjs     base URLs per service, User-Agent, random suffix, credential resolution
  helpers/http.mjs       JSON in/out, bearer token, brief() for evidence
  helpers/asserts.mjs    status checks, envelope unwrap, list/get envelope checks
  helpers/runner.mjs     Suite(service).case(api, title, fn) / .skip(api, reason)
  helpers/session.mjs    identity bootstrap (section 5), SkipError
  helpers/fixtures.mjs   cross-service fixtures, built once per process (section 6)
  <service>.flow.mjs     ONE per service, runnable alone
  run-all.mjs            every flow in one process, in dependency order -> report.json
  coverage-gate.mjs      API list vs report.json; exit 0 only at 0 MISSING
  inventory/<service>.json   the committed route lists the gate reads
  seed/seed-sample-data.mjs  the sample-data seed (section 10)
```

Commit `inventory/` so a revision's gate can be reproduced. Git-ignore `report.json`.
