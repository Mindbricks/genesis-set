# Running and debugging the generated services locally, section 9: Whose fault it is

One section page of `run-locally.md`. The card [`../run-locally.md`](../run-locally.md) holds
the start sequence and one line per rule (ids `GRL9.<k>` for this page); this page holds the
full text. Read it when a step or a rule of the card sends you here, once per run. "Section N"
in the text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis
page next to the card.

## 9. Whose fault is it, and where the fix goes

| You found | Owner | Action |
|---|---|---|
| An authored slot is wrong: an MScript expression, a where column, an action's parameters, a role or route | Blueprint | Fix the blueprint, validate, rebuild, pull, rerun. Discard the local experiment. |
| Your custom code (a library or edge function body in the blueprint) | Custom code | Fix it in the blueprint ([custom-code.md](../custom-code.md)), validate, rebuild. |
| A file you added to the repo, or under `service-files/` | You | Fix it in place; it survives rebuilds. |
| A generated framework line mishandles a legal input, or a model/route fails to compile or load | Compiler | Report it with the evidence below. Do not patch the generated file. |
| Missing env, key, provider credential or peer address | Your deployment | Fix env or keys; nothing to rebuild. |

Report a compiler fault with: the request id or build job id of the build, the repo and commit, the
generated file and line, the input that reaches it, the local log line and the original `requestId`.
A local reproduction is the strongest report; file it before you ship any workaround.

Never:

- hand-edit a generated file as a durable fix (it is overwritten and counted at the next build);
- weaken a blueprint or test just to get green; classify the red first;
- copy an env or secrets file into a commit, a report or a chat;
- treat a local edit that confirmed the diagnosis as the fix. The fix lands in the blueprint or in
  your custom code, then a rebuild ships it.
