# Testing the generated services, section 8: Reasoned skips

One section page of `testing.md`. The card [`../testing.md`](../testing.md) holds the checklist
as steps and one line per rule (ids `GTS8.<k>` for this page); this page holds the full text.
Read it when a step or a rule of the card sends you here, once per run. "Section N" in the text
names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page next
to the card.

## 8. Reasoned skips: the taxonomy

A skip is a covered-with-reason verdict. The reason is a string with a class prefix, so the gate
counts it as covered and a human can audit every one. Two mechanics:

- **static** `suite.skip(api, reason)`: decided from the route row before any call;
- **thrown** `throw new SkipError(reason)` inside a case or fixture: decided from live evidence, so
  when the cause disappears the case PASSES with no code change.

| Class (prefix) | When | Mechanic | Must carry |
|---|---|---|---|
| `STATIC-TRANSPORT` / `cron-only` / `internal-call-only` | no external transport AND the test transport cannot reach it either (a service built before the transport existed: the census route answers 404) | static | the transport the row declares, and why section 7 does not reach it |
| `KNOWN-DEFECT <ref>: <symptom>` | a filed product defect blocks the case | thrown | the issue ref AND `brief(res)` evidence (status, body head, requestId) |
| `ENVIRONMENT: <what>` | your stack cannot support it (a capacity cap, an unbound provider, no echoed approval code) | static or thrown | the evidence and what would unblock it |
| `BLOCKED-IDENTITY: <why>` | a section 5 actor could not be bootstrapped | thrown by `session.mjs`, cascades | the login failure `brief` |
| `BUILT-IN-UNUSED: <what the product does instead>` | a built-in row the plan looked at and the product does not use. Never on a designer API: an unused designer API is a design question, not a skip | static | the one-line product reason |
| precondition (`no rows yet`, `provider boundary: ...`) | the case's data precondition did not hold on this run | thrown | the response that showed it |

Watch the precondition class. It is legitimate when the product allows the empty state, and a
hidden fail when the precondition SHOULD have held (a fixture that silently did not create the
row). A precondition skip on a fixture-backed case is re-triaged as a fail.

**A gate carries its true root's class, never a bare `precondition`.** The fixture holds the
response that caused its failure; no downstream case does. So at the point a fixture gives up it
classifies its own first failure (section 9 ladder) and throws that class with evidence. Every
dependent case inherits the same string, so the skip ledger counts one classified family, not N
unexplained preconditions. A `precondition` skip on a case whose fixture ran and failed is a
mislabelled gate: fix the gate's class, do not re-triage the case.

**Never:** weaken an assertion, widen a status set to turn a red green, delete a case, mark a fail
as a skip without a class and evidence, or change the product to fit the test. 95 % passing with
real defects accurately flagged beats 100 % with failures skipped.
