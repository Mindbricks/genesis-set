# Testing the generated services and seeding sample data

How to prove that the services Genesis generated do what the blueprint says, and how to fill
a running stack with a small, believable dataset. Genesis runs nothing for you: the suite and
the seed are code in your own repo, run against your own stack (see [run-locally.md](run-locally.md)),
and they read your own logs and database when a case goes red.

For the plan and the report documents that mind-set writes, see
`procedures/design/writers/test-plan.md` and `procedures/design/writers/test-report.md`
(schema: `procedures/design/schemas/test-report.v1.json`). This page does not repeat them; it
covers the suite itself.

**This file is the card.** It holds the layout, the steps and every rule as an id
(`GTS<section>.<k>`) and one line. Each section's full text is a page in `testing/` next to this
file. Read the card once; open a page when a step or a rule needs its detail (a route, a shape, a
table), each page at most once per run.

| Page | Open it when |
|---|---|
| [`01`](testing/01-what-the-suite-is.md) | what the suite proves; the layout |
| [`02`](testing/02-conventions.md) | case keys, the population, routes, headers |
| [`03`](testing/03-scaffold.md) | the fill order; `actionFailures`; approval-gated APIs |
| [`04`](testing/04-running.md) | running, the gate, `report.json` |
| [`05`](testing/05-identity.md) | the three actors |
| [`06`](testing/06-fixtures.md) | fixtures, memo classes, mock payments |
| [`07`](testing/07-test-transport.md) | Kafka, cron, internal, machine-only rows; decision and fiscal mocks |
| [`08`](testing/08-skips.md) | writing a skip |
| [`09`](testing/09-triage.md) | a red: the ladder, the fix policy |
| [`10`](testing/10-sample-data.md) | the sample-data seed |
| [`11`](testing/11-checklist.md) | the full checklist |

`tests/` in your own repo: `helpers/` (`config`, `http`, `asserts`, `runner`, `session`,
`fixtures`), one `<service>.flow.mjs` per service, `run-all.mjs` (-> `report.json`, git-ignored),
`coverage-gate.mjs`, `inventory/<service>.json` (committed), `seed/seed-sample-data.mjs`.

## Steps (the checklist of section 11)

1. The test plan (`procedures/design/writers/test-plan.md`) before the first script.
2. Copy every service's route rows into `inventory/<service>.json`; refresh after a rebuild.
3. Helpers, then `auth.flow.mjs` green: three actors, or a `BLOCKED-IDENTITY` finding.
4. One flow per service in dependency order: every designer API gets a case or a classed skip.
5. Probe `mock-status` before a paid chain; drive Kafka, cron, internal and machine-only rows
   through the test transport.
6. `node tests/run-all.mjs`, then `node tests/coverage-gate.mjs` until `GATE: PASS`.
7. Triage every red (section 9); fix design faults in the blueprint, report codegen faults.
8. Seed: public API, stable keys, run twice (`created: 0`), verify by read-back.

## Rules (id and one line; the page holds the full text)

### 1. What the suite is: [`01-what-the-suite-is.md`](testing/01-what-the-suite-is.md)

- **GTS1.1 Public HTTP only.** Real login, fixtures through the APIs; never a row written to the database.
- **GTS1.2 Completeness by script.** Every designer API passed or skipped with a reason; zero with neither.

### 2. Conventions: [`02-conventions.md`](testing/02-conventions.md)

- **GTS2.1 Case key.** `(service, apiName)`, the name copied verbatim.
- **GTS2.2 Population.** Every designer API; a built-in only when the plan lists it.
- **GTS2.3 Copy routes.** From `_api.json` or `/openapi.json`, never composed.
- **GTS2.4 User-Agent.** On every request.
- **GTS2.5 Real today.** Random per-process suffixes.
- **GTS2.6 200 family.** `expectStatus(res, [200, 201])`.
- **GTS2.7 No secret in a tracked file.** Nothing logged, reported or committed.

### 3. Scaffold, then fill: [`03-scaffold.md`](testing/03-scaffold.md)

- **GTS3.1 Never one output.** Route list, helpers + auth, one flow at a time, then gate.
- **GTS3.2 Case shape.** A session, a fixture, ONE call, one promised assertion.
- **GTS3.3 actionFailures.** Assert absent on every write; never re-run a create.
- **GTS3.4 Approval.** `403 APPROVAL_REQUIRED` is a step: `approvedCall`, assert both legs.

### 4. Running and reporting: [`04-running.md`](testing/04-running.md)

- **GTS4.1 Gate is not health.** Report the coverage gate and the fails.
- **GTS4.2 One run at a time.** Never during a rebuild; check `/health` first.

### 5. Identity bootstrap: [`05-identity.md`](testing/05-identity.md)

- **GTS5.1 Three actors.** Customer, staff (fresh login after the grant), super-admin.
- **GTS5.2 Super-admin credential.** From the environment at runtime only; never printed.
- **GTS5.3 Blocked identity.** A finding with the 403 body; never reset a password in the database.

### 6. Fixtures: [`06-fixtures.md`](testing/06-fixtures.md)

- **GTS6.1 Through the APIs.** Once per process, a chain like the product flow.
- **GTS6.2 once() caches permanent rejections.** Never a transient one.
- **GTS6.3 Parents open.** Destructive cases get a fresh fixture.
- **GTS6.4 No card data.** `mock: false` means live: stop the paid chain.

### 7. The test transport: [`07-test-transport.md`](testing/07-test-transport.md)

- **GTS7.1 When open.** A non-production slot, `MB_TEST_TRANSPORT` unset; super-admin only.
- **GTS7.2 Census first.** `GET /admin/test-transport`, never a guessed name.
- **GTS7.3 Assert the effect.** The drive answer only says it happened.
- **GTS7.4 Machine token.** Mint and call on one slot; `422 TEST_TRANSPORT_TARGET_UNVERIFIED`.
- **GTS7.5 mintSessionForUser.** A token minted on auth, never a skip.
- **GTS7.6 Decision and fiscal mocks.** `[[mock-decision ...]]`; `configuration.behavior`.

### 8. Reasoned skips: [`08-skips.md`](testing/08-skips.md)

- **GTS8.1 Class prefix and evidence.** Static or thrown.
- **GTS8.2 A gate carries its root class.** Never a bare `precondition`.
- **GTS8.3 Never.** Weaken, widen, delete, or unclassed skips.

### 9. Triage: [`09-triage.md`](testing/09-triage.md)

- **GTS9.1 Classify every fail first.** Group by the first failing fixture.
- **GTS9.2 Classes.** Test, design, codegen, environment, partial write.
- **GTS9.3 Fix policy.** Blueprint, rebuild; never a generated file; cap 3 per class.

### 10. Sample data: [`10-sample-data.md`](testing/10-sample-data.md)

- **GTS10.1 Not SeedData.** Post-test, cross-service, through the API.
- **GTS10.2 Five rules.** Public API, idempotent, seeded stock images, real login, fail loud.
- **GTS10.3 Twice-run check.** `--expect-existing`; verify by read-back.
- **GTS10.4 Shared stage.** Only when the owner asks; catalog only, no reset.

### 11. Checklist: [`11-checklist.md`](testing/11-checklist.md)

- **GTS11.1 Checklist.** The steps above in full.
