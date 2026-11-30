# Testing the generated services, section 4: Running and reporting

One section page of `testing.md`. The card [`../testing.md`](../testing.md) holds the checklist
as steps and one line per rule (ids `GTS4.<k>` for this page); this page holds the full text.
Read it when a step or a rule of the card sends you here, once per run. "Section N" in the text
names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page next
to the card.

## 4. Running and reporting

- `node tests/<service>.flow.mjs` runs one flow: the authoring unit.
- `node tests/run-all.mjs` runs all flows in ONE process, so sessions and fixtures are shared,
  and writes `tests/report.json`. Exit code 1 on any fail.
- `node tests/coverage-gate.mjs` takes the best verdict per `(service, api)` (pass > fail > skip),
  prints per service covered / failing / skipped (with reasons) / MISSING / extra, and exits 0 only
  at 0 MISSING. A gate PASS with fails is still a red suite: the gate measures coverage, the run
  measures health. Report both numbers.
- Run one suite at a time. Two concurrent runs race each other's fixtures (unique slugs, cart
  state, order transitions). Do not run the suite while a rebuild or a redeploy is in flight, and
  make sure the stack runs the build you think it runs (check `/health` after a restart): a run
  against the previous build "proves" a fix that is not live.

If you want the run recorded as a test report, make `report.json` match the schema of
`procedures/design/schemas/test-report.v1.json`. The shape the schema expects:

```json
{ "project": "<codename>", "env": "dev", "base": "<base url>",
  "ranAt": "<iso>", "durationMs": 86498,
  "summary": { "pass": 84, "fail": 0, "skip": 40 },
  "services": { "auth": { "pass": 44, "fail": 0, "skip": 4 } },
  "results": [ { "service": "auth", "api": "login", "title": "fresh user can log in",
                 "status": "pass", "ms": 1287 },
               { "service": "order", "api": "shipOrder", "title": "...",
                 "status": "skip", "reason": "KNOWN-DEFECT <ref>: ..." } ] }
```

`summary` and every `services.<service>` must equal the counts of `results[]`; `api` is the API
name verbatim; `reason` carries the class prefix of section 8. Keep headers, bodies and tokens out
of it.
