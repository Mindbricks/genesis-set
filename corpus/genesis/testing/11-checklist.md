# Testing the generated services, section 11: Checklist

One section page of `testing.md`. The card [`../testing.md`](../testing.md) holds the checklist
as steps and one line per rule (ids `GTS11.<k>` for this page); this page holds the full text.
Read it when a step or a rule of the card sends you here, once per run. "Section N" in the text
names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page next
to the card.

## 11. Checklist

- [ ] Test plan written (`procedures/design/writers/test-plan.md`) before the first script.
- [ ] `inventory/<service>.json` fresh for every service (re-copied after each rebuild).
- [ ] Helpers and `auth.flow.mjs` green; three actors bootstrap, or a `BLOCKED-IDENTITY` finding
      is reported with the 403 body.
- [ ] One flow per service; every designer API has a case or a class-prefixed skip; built-ins only
      where the plan lists them.
- [ ] Routes copied from `_api.json` / `/openapi.json`, a `User-Agent` on every call.
- [ ] Every write case asserts no `actionFailures`; every approval-gated API goes through
      `approvedCall` and asserts both legs.
- [ ] `mock-status` probed (`mock: true`, `transport: "present"`); no card data anywhere.
- [ ] Kafka, cron, internal and machine-only rows driven through the test transport.
- [ ] `run-all` then `coverage-gate`: `GATE: PASS`, and fails are 0 or each classified and capped.
- [ ] Every skip carries its class and evidence; fixture gates throw their true root's class.
- [ ] Design faults fixed in the blueprint and rebuilt; codegen faults reported with evidence.
- [ ] Seed: public API only, stable keys, seeded stock images, real login, fail loud, run twice
      with `created: 0` on the second run, counts verified by read-back.
