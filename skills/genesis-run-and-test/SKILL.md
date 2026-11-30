---
name: genesis-run-and-test
description: Run, debug and test the services the Genesis compiler generated, on the user's own machine - start the stack (the docker-compose deploy files or one service natively), read /health (alive is not ready), reproduce a failure and decide whose fault it is, write and run the API test suite, drive Kafka / cron / internal APIs through the generated test transport, and seed sample data. Use it after a Genesis build when the user wants to see the services work, test them or debug them. Do not use it to compile (genesis-compiler-api) or to deploy to a hosting target (genesis-deploy).
---

# Running and testing the generated services

Genesis never runs anything for the user: you run the generated services with the user's own
tools. Everything stays on the user's machine; nothing is sent to Genesis.

For: starting the stack, health, reproducing and routing a failure, the API test suite, the test
transport, the sample-data seed. Not for: compiling (genesis-compiler-api) or deploying to a host
(genesis-deploy).

## Documents

- Read `{{MIND_SET}}/guides/core-rules.md` once; the rules below are cited by id.
- The card `{{CORPUS}}/genesis/run-locally.md` (start sequence, health, checklist) before the
  first start; the card `{{CORPUS}}/genesis/testing.md` (layout, steps) before the first test.
  Their pages (`{{CORPUS}}/genesis/run-locally/`, `{{CORPUS}}/genesis/testing/`) on demand, each
  once per run (CR22).
- The test plan and report are mind-set's: `{{MIND_SET}}/procedures/design/writers/test-plan.md`
  and `{{MIND_SET}}/procedures/design/writers/test-report.md`. Write them as mind-set says.
- Payment and subscription flows: `{{CORPUS}}/genesis/procedures/howto-payment-flow.md` and
  `{{CORPUS}}/genesis/procedures/howto-subscription.md`, next to their mind-set procedures.

## Steps

1. **Check out** every service repository side by side at the build's commit: the job's
   `commitSha` for a pushed build, otherwise the folders `genesis_deliverService` wrote (GRL1.3).
2. **Start** by the run-locally card's start sequence: `docker info` first; no runtime is
   GRL4.11 (the user installs one, or one service runs natively on a database only). The
   `docker-compose` files (GRL4.1, GRL4.2) or one service natively (GRL4.7). One Ed25519 key per
   service (GRL3.2). Credentials only through `genesis_requestKey` and
   `genesis_writeKeyToEnvFile` (GRL4.5, CR19). Mail and SMS go to the sink, read on the board's
   Mail tab (GRL4.6).
3. **Health:** wait for `readiness.ready: true` and `boot.state: ready`; a 200 alone is only
   alive (GRL6.1, GRL6.2).
4. **Test** by the testing card's steps: copied routes (GTS2.3), one case per designer API
   (GTS2.1, GTS2.2), the three actors (GTS5.1), the test transport as super-admin for Kafka, cron,
   internal and machine-only rows (GTS7.1 to GTS7.4; a peer mint can answer
   `422 TEST_TRANSPORT_TARGET_UNVERIFIED`, its `extra.targetLanguage` says why), the gate
   (GTS4.1). Never weaken an assertion (GTS8.3).
5. **A failure:** reproduce it (GRL8.1, GRL8.2), classify it (GTS9.1, GTS9.2), route the fix
   (GRL9.1, CR16). Never patch a generated file (CR10).
6. **Seed** sample data when asked (GTS10.1 to GTS10.4).

## Done when

The run-locally checklist holds (GRL10.1), the gate passes with every fail classified, and the
report says what ran, passed, was skipped and why, and what is still running.
