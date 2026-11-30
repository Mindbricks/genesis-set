# The Genesis Compiler API, section 1: What Genesis generates

One section page of `compiler-api.md`. The card [`../compiler-api.md`](../compiler-api.md) holds
the call order and one line per rule (ids `GCA1.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

The Genesis Compiler API compiles an OpenAPPL blueprint into the source code of its services.
You write and validate the blueprint locally with mind-set; Genesis turns it into code; you run,
test and deploy that code yourself. No project is created or managed anywhere: everything the
compiler needs comes from the blueprint and the request.

You call it through the `genesis_*` MCP tools that genesis-set installs (section 3). For CI or a script
without an agent, the same endpoints are plain REST (section 9).

## 1. What Genesis generates

- Every service of the blueprint: `auth`, `bff`, `notification`, the agent hub when it is
  declared, and each business service, in the language of the request (`nodejs` unless the API
  enables more).
- The derived services: `mcpbff` (always nodejs), `document` (the project's documentation
  service) and `frontend` (the per-service frontend prompt documents). They are part of the
  service list `genesis_validateApplication` answers.
- Not generated: the admin panel (`panel`) and a platform SDK repository (`sdk`). Asking for them
  answers `422 GENESIS_SERVICE_NOT_AVAILABLE`.
- Optionally, per build, deploy artifacts for your own deploy (section 7 and [deploy.md](../deploy.md)).

Genesis never deploys anything and never runs your services.
