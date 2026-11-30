# Extending the generated code: custom code, section 2: The four escape hatches

One section page of `custom-code.md`. The card [`../custom-code.md`](../custom-code.md) holds
the central rules and one line per rule (ids `GCC2.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

## The four escape hatches

Pick the lowest layer that carries the requirement.

| Hatch | Scope | Language |
|---|---|---|
| MScript | one pattern field (condition, where clause, default, response value) | JavaScript, transpiled to the service language |
| `ArrowFunctionAction` | one step inside one Business API | JavaScript body, spliced into the service |
| `ServiceLibrary` function | reused across the service, callable as `LIB.<moduleName>(...)` | the service's own language |
| `EdgeController` + edge function | a whole route (REST, Kafka) outside the action workflow | the service's own language |

Choice rules:

- A predicate, derived value or payload field: MScript.
- A transform of 1 to 10 lines used in one API that MScript cannot express: `ArrowFunctionAction`.
- Logic used in three places, or longer than about 10 to 30 lines: a library function.
- A route that must own the whole request (provider webhook with its own signature, binary
  download, a bespoke report, a Kafka consumer): an edge controller. If the operation reads and
  writes data objects in the request, validate, act, respond shape, declare a Business API instead.
- If it is persisted, declare it on the data object. Custom code is behaviour, not data. Tables
  that a library reaches into outside the blueprint are invisible to migrations and will drift. For a
  derived counter, declare the column and keep it up to date with an update action on a cron API.

Only MScript is portable. Library and edge bodies are never transpiled and never bridged: they are
written in the service's language.
