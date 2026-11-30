---
name: genesis-generated-code
description: Work with what the Genesis compiler generates from an OpenAPPL blueprint - the runtime behaviour of the generated services (payment and subscription ladders, verification codes, mail and SMS sinks, credential fallbacks, per-language support), custom code (library functions, edge controllers, dbLayer, LIB / API) and the Genesis steps next to the mind-set procedures. Use it while following a mind-set procedure for a project compiled by Genesis, when the blueprint needs custom code, and when a generated service behaves unexpectedly. Do not use it to write the blueprint itself (mind-set), to call the Compiler API (genesis-compiler-api) or to run and test the services (genesis-run-and-test).
---

# The Genesis compiler's output

genesis-set adds to mind-set; it never repeats it. The procedures are mind-set's, at
`{{MIND_SET}}/procedures/`. For each procedure that has Genesis-specific steps, genesis-set
ships one additions file under `{{CORPUS}}/genesis/procedures/` with the same name; the index is
`{{CORPUS}}/genesis/procedures/README.md`.

For: the Genesis steps of a mind-set procedure, custom code, a generated service that surprises
you. Not for: writing the blueprint (mind-set), the Compiler API (genesis-compiler-api), running
and testing (genesis-run-and-test).

## Documents

- Read `{{MIND_SET}}/guides/core-rules.md` once; the rules below are cited by id.
- The additions file of the procedure you follow (from the index), before you start it.
- Custom code: the card `{{CORPUS}}/genesis/custom-code.md` fully, before the first library
  function, edge controller or arrow-function action; its pages (`{{CORPUS}}/genesis/custom-code/`)
  on demand, each once per run (CR22). The pattern shapes are mind-set's
  (`{{MIND_SET}}/procedures/blueprint-authoring/08-library-functions.md`).
- `{{CORPUS}}/genesis/pitfalls.md`: compiler facts that look like bugs (verification-code echo and
  sinks by `CONFIG_ENV`, credential fallbacks, payment tables, signing keys, empty peer addresses,
  a service that never exits at boot).
- `{{CORPUS}}/genesis/compile-results.md`, section 7, for a compiler fault.

## Steps

1. **Follow the mind-set procedure as it is.** Where its additions file ADDS steps, do them
   there; where it REPLACES a step (quoted by its first words), do the Genesis version.
2. **A runtime rule** of the additions (error codes, admin routes, mock transports, health
   fields) is how generated code behaves: a different answer is a finding to report, not a reason
   to change the blueprint.
3. **Custom code:** the lowest hatch that carries the need (GCC2.1); the code lives in the
   blueprint and is re-injected at every compile (GCC1.1); never an edit of a generated file
   (GCC1.2, CR10); added files and `service-files/` survive (GCC1.3); it runs with full privileges
   (GCC1.5). Calls: `LIB` / `API` (GCC3.1, GCC3.2), `dbLayer` (GCC8.2, GCC8.3), another service's
   data only through its projection (GCC9.1 to GCC9.3).
4. **A surprise:** check pitfalls first, then route the fault (CR16): blueprint, your deploy
   (env, keys, peers), or the compiler with the job id and the exact error.

## Done when

The procedure's Genesis steps are done, the custom code is in the blueprint and validates, and
every surprise is fixed in its owner or reported.
