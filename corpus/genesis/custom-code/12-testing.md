# Extending the generated code: custom code, section 12: Testing custom code

One section page of `custom-code.md`. The card [`../custom-code.md`](../custom-code.md) holds
the central rules and one line per rule (ids `GCC12.<k>` for this page); this page holds the
full text. Read it when a step or a rule of the card sends you here, once per run. "Section N"
in the text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis
page next to the card.

## Testing custom code

A generated service collects `**/__tests__/**/*.test.ts` and `**/*.spec.ts`, and nothing else.
`__tests__/mytest.ts` and `my.test.js` are silently never run. Keep helper modules out of
`__tests__/` (the convention is a sibling `__testutils__/`), because jest would collect them as
empty suites and fail the run. Test an edge function by passing a mocked context
(`{ body, headers, session }`) and asserting the return value; mock `dbLayer` so unit tests never
touch a database, and mock `ServiceIndexer` for cross-service reads. The aliases `common`,
`dbLayer` and `models` resolve under jest. More in [testing.md](../testing.md).
