# Extending the generated code: custom code, section 1: The central rules

One section page of `custom-code.md`. The card [`../custom-code.md`](../custom-code.md) holds
the central rules and one line per rule (ids `GCC1.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

## The central rules

1. **Custom code is part of the blueprint.** Library function bodies and edge function bodies are
   fields of the blueprint (`moduleBody`). The compiler re-injects them into the service at every
   build. To change them, change the blueprint and compile again.
2. **Never edit a generated file to change behaviour.** The next compile overwrites it, and the
   overwrite is counted in that build's `addedLines`.
3. **Files you add survive.** A file you add to a service repo outside the generated paths stays
   through every rebuild. Service files under `service-files/` are always yours.
4. **Where service-file bytes live.** The bytes stay in your service repo. The blueprint
   holds only the manifest (`path`, `visibility`, `contentType`, `size`, `sha256`); the compiler
   will read the bytes from your repo in a later release. A build that pushes keeps
   `service-files/` as it is; today every build skips the declared service files and its log says so (`service files skipped
   in Genesis builds`).
5. **Custom code runs with the service's full privileges.** There is no sandbox for MScript, arrow
   functions, library functions or edge functions. Review them like any code you ship.
