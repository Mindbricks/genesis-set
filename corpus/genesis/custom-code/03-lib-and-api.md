# Extending the generated code: custom code, section 3: `LIB` and `API`

One section page of `custom-code.md`. The card [`../custom-code.md`](../custom-code.md) holds
the central rules and one line per rule (ids `GCC3.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

## `LIB` and `API`: the ambient containers

In nodejs every hatch reaches the same two globals. No import is needed.

| Container | Holds | Call |
|---|---|---|
| `LIB` | this service's `library.functions[]` modules (plus native kernels) | `LIB.<moduleName>(...)` |
| `API` | this service's Business APIs that set `controllers.internalCallSettings.hasInternalCallController: true` | `await API.<apiName>({ ...params })` |

They are installed on `globalThis` at boot (`src/index.ts`) and typed by `src/lib/index.ts` and
`src/global.d.ts`. Rules:

- Call them inside the exported function, never at module load time. A top-level `API.x()` runs
  before the install.
- `API` names are exact and case-sensitive. An unknown name is `INTERNAL_API_NOT_FOUND` and an API
  without the controller is `INTERNAL_API_NO_CONTROLLER`, both at design time. Computed access
  (`API[expr]`) cannot be checked and draws a warning.
- An internal call runs as the system with a null session. On nodejs and rust the second argument
  carries a session: `await API.getOrder(params, { session: this.session })`. Even then role and
  ownership gates stay bypassed, so the calling code must enforce access. A `session` key inside
  `params` is plain input data.
- An internal call bypasses object moderation: a get or list of an `onPlace` object returns every
  row, unapproved ones too. The same holds for direct `dbLayer` reads. Filter before relaying to a
  user.
- Nested internal calls fail with `INTERNAL_CALL_DEPTH_EXCEEDED`.
