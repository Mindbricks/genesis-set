# Extending the generated code: custom code, section 6: Native MScript expression slots

One section page of `custom-code.md`. The card [`../custom-code.md`](../custom-code.md) holds
the central rules and one line per rule (ids `GCC6.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

## Native MScript expression slots

Use the portable `js` expression for a blueprint that targets several languages. A
nonempty native expression is inserted into its target's generated evaluator.
Expression slots and library module bodies have different contracts.

| Target | Native expression contract |
| --- | --- |
| Java | The generated manager evaluates the expression in a synchronous `Supplier`. `this` is the manager. Use a map lookup or `MScriptRuntime.prop(this.order, "status")` for nested values. `prop` returns null for a null receiver. |
| .NET | The manager evaluates the expression in a synchronous `Func`. Read custom context from `Context["order"]` or `Ms.Get(this, "order")`. The lambda has no top-level `await`. The wrapper completes a returned `Task` or `ValueTask` before using its value. |
| Rust | In API managers, `this` is the JSON snapshot from `self.this_view()`. Read members with JSON indexing or the MScript `member` helper. The synchronous closure returns the value directly. Value-model slots require a `serde_json::Value`, such as `serde_json::json!(true)`. Other slots can wrap the result in JSON themselves. |

For .NET expressions, the first non-nullish key wins in this order
`csharp`, `cs`, `dotnet`. An empty winning key falls back to translating `js`
(or `value`) and shadows subsequent aliases. For example, in
`{ "js": "40 + 2", "csharp": "", "cs": "6 * 7" }`, .NET translates
`40 + 2`. Remove the empty alias to use `cs`. A .NET library module body
uses only `moduleBody.csharp`.

Design validation, native syntax checking and translation during generation
each report their own findings. A valid design can still encounter a per-slot
translation refusal. For example, fiscal lifecycle conditions and scripts
refuse translator warnings and unsupported waits, while JobStream reports
translator warnings. Use the failed build's `buildErrors` entry to locate the
service, slot and source expression. Read [the compile result guide](../compile-results.md)
for diagnosis and repair the exact expression that failed.
