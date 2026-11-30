# The Genesis Compiler API, section 2: Identity

One section page of `compiler-api.md`. The card [`../compiler-api.md`](../compiler-api.md) holds
the call order and one line per rule (ids `GCA2.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

## 2. Identity comes from the blueprint

- The **codename** is `projectSettings.basicSettings.name`: one lowercase word. It prefixes the
  repository names (`<codename>-<service>-service`), index names and event topics, and it is the
  `codename` filter of `genesis_getBuilds`. Choose it once: renaming it later renames everything
  generated from it.
- The display name is `projectSettings.basicSettings.fullname`.
- The generated services may use a **project id**. When you create a new blueprint, write a
  stable id into it once (a fresh UUID) and never change it. To Genesis that id is an opaque
  label: it selects nothing, so the same blueprint compiles the same way for any account.
- There is no binding file in the project folder, and genesis-set never writes one.
