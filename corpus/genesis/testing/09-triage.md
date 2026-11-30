# Testing the generated services, section 9: Triage and the fix policy

One section page of `testing.md`. The card [`../testing.md`](../testing.md) holds the checklist
as steps and one line per rule (ids `GTS9.<k>` for this page); this page holds the full text.
Read it when a step or a rule of the card sends you here, once per run. "Section N" in the text
names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page next
to the card.

## 9. Triage: the ladder and the fix policy

After every run, classify EVERY fail before touching anything. In the pilot, 27 of 32 first-round
reds were one root (a `whereClause` that named `userId` where the pattern's column is `ownerId`),
and the second round's 27 were one root again (an inter-service 404 on an unmounted route family).

1. **Group by first-failing fixture.** A red fixture takes every dependent case with it. Read the
   first failure's `brief`, fix that, re-run, then look at the survivors. Never fix a cascade case
   by case.
2. **Read the evidence you have:** `brief(res)` (status, body, `requestId`, `errMsg_*`), the
   fixture's trace, then the service's own log around the request time. The log line with the same
   `requestId` names the stage that threw. If the log does not show it, reproduce the request
   against your local stack with the same case. Query the database read-only to compare a row with
   the API's answer; never write to it.
3. **Classify.** The class decides the remedy:

| Class | Tell | Remedy |
|---|---|---|
| Test fault | wrong parameter name, wrong envelope key, a precondition the case never set up, a validator message that contradicts the doc (the live error outranks the doc) | fix the test; the generated service's source or `_api.json` settles a shape question in one read |
| Design fault (blueprint) | an authored slot is wrong: a `whereClause` column, an MScript expression, a missing role, a validation the spec never asked for | fix the BLUEPRINT, validate, rebuild, redeploy, refresh the route list, re-run. Cap 3 attempts per failure class, each changing something; then surface |
| Codegen fault | generated framework code fails: a 500 with a stack in generated code, a route the list advertises but the app does not mount, a sibling call that 404s on a generated path | collect the evidence (route, `brief`, `requestId`, log excerpt, route row, blueprint path), report it to the Genesis team, and make the case a `KNOWN-DEFECT <ref>` skip thrown from the live response |
| Environment | your stack cannot do it (capacity, an unbound provider, a missing external surface) | `ENVIRONMENT` skip with evidence and the unblock condition |
| Partial write | a `200` / `201` carrying `actionFailures` | classify by the FIRST entry's `action` + `error` like a red of that action; never by the status, never by re-sending a create |

Restate a fix's precondition before applying it to a second case: same-shape reds have different
roots.

**Fix policy, non-negotiable.**

- A failing test is not license to change the product. A design fault is fixed in the blueprint
  and rebuilt (`procedures/blueprint-authoring.md`); the suite re-runs against the new build.
  Never hand-edit generated files to pass a test (they are overwritten on the next build; see
  [custom-code.md](../custom-code.md) for where your own code lives), and never write rows into the
  database to set up state the API could not create.
- A workaround you ship (a fixture that routes around a broken generated path, a widened status
  set "because the service answers 500 sometimes") is a defect report's trigger: report first,
  then decide whether it stays as a tripwire skip.
- Cap and surface: three attempts per failure class, then the user decides, with the reds quoted,
  the classification and the evidence trail, never summarised away.
