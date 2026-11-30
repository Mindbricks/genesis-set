# Extending the generated code: custom code, section 4: Library functions

One section page of `custom-code.md`. The card [`../custom-code.md`](../custom-code.md) holds
the central rules and one line per rule (ids `GCC4.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

## Library functions

`services.library` holds one library per service, with these partitions:

| Partition | Holds | Body key |
|---|---|---|
| `functions[]` | reusable functions | `ts` (preferred) or `js` on nodejs; the language key elsewhere |
| `edgeFunctions[]` | request handlers | same |
| `templates[]` | render templates | `ejs` |
| `assets[]` | server-side static text | `json`, `svg`, `txt`, `html` |
| `public[]` | files served at a public URL | same |
| `pdfTemplates[]` | PDF templates (page setup, header, footer, metadata) | EJS body plus layout fields |
| `hooks[]` | binds a `functions[]` module to service startup or shutdown | none |

### How the compiler picks a body

`moduleBody` is an object keyed by language, not file extension: `ts`, `js`, `python`, `java`,
`csharp`, `go`, `rust`. The compiler takes the key of the service's language (nodejs: `ts`, then
`js`). A module with no body for that language does not fail the build. It is emitted as a stub that
throws at runtime (for example "lib 'computeShipping' has no nodejs (js/ts) body") and the build
prints a warning. So read every build warning, and give each language you generate its own body.
A `php` key is kept but no service reads it.

Name rules: `moduleName` is camelCase, unique in its partition, and is the name MScript uses and
the file base name.

### A nodejs function

A module must export one function. `module.exports = { a, b }` and `exports.a = ...` are refused
(`NO_EXPORT`), because the runtime binds the module itself as `LIB.<moduleName>`.

```ts
module.exports = function shippingFee(order: { weightKg: number; zone: string; subtotal: number }): number {
  if (!order || order.weightKg <= 0) throw new Error('order weight required');
  if (order.subtotal >= 250) return 0;
  return Math.round(order.weightKg * 12 * 100) / 100;
}
```

Call it from a `FunctionCallAction` with `callScript: { "js": "LIB.shippingFee({ ... })" }`. The
result lands on the workflow context as `this.<contextPropertyName>` (the action `name` when no
property name is set). Schedule that action before the step that reads it. For example, a data
clause item that reads it needs the action at `afterCheckBasicAuth`, because the data clause is
built after that step.

Several helpers in one module: declare the function, attach members, export it.

```js
function textTools() {}
textTools.slug = (s) => String(s).toLowerCase().replace(/\s+/g, '-');
module.exports = textTools;
```

Then `LIB.textTools.slug(this.title)` works. Write `await` yourself where an attached member is
async; the validator does not check it. The validator trusts attached members only for this plain
shape (no `this`, `arguments`, `eval`, prototype tricks or reads of `process`). Anything else is
valid JavaScript, but the members are then not counted and `LIB_BARE_FUNCTION_MEMBER_ACCESS`
fires.

Undeclared names fail the build before anything is committed. The failed build names the function,
the identifier and the line. Allowed without declaration: `LIB`, `API`, the CommonJS names, Node
globals and JavaScript built-ins. Reach a runtime-specific name through `globalThis.Deno?.exit()`,
not `Deno.exit()`. The same check runs in the repo as the `correctness/noUndeclaredVariables` lint rule on
`src/lib/functions/**` and `src/lib/edge/**`: `npm run lint` shows it.

To give a function the whole workflow context (API params, the session, earlier action results),
pass `this`: `LIB.quoteOrder(this)`. Pass plain fields instead for a pure helper that is easy to
test. A function that writes rows forwards `{ session, requestId }` to the `dbLayer` helper.

### Publishing Kafka events from a function

A function that publishes with `ServicePublisher` lists every topic in `publishes` on the library
module, named as it goes on the wire (`<codename>-<service>-service-<event>`). The compiler cannot see
inside a body. Without the declaration, a listener on that topic is reported producerless at boot
(`KafkaSubscriptionsWithoutProducer`, ERROR) and at design time (`KAFKA_TOPIC_NO_PRODUCER`). Code that
is not a library module declares on `serviceSettings.serviceOptions.publishes`. A lifecycle hook that must
announce a fact calls a library function that publishes. An `API.*` call from a hook that already
runs inside an internal call fails with `INTERNAL_CALL_DEPTH_EXCEEDED`.

### Startup and shutdown hooks

`hooks[]` entries (`name`, `trigger` of `startup` or `shutdown`, `moduleName`) run a `functions[]`
module automatically. Only `functions[]` modules are valid (`HOOK_MODULE_NOT_FOUND`).

- Startup hooks run on every boot, so the function must be idempotent (upserts, existence checks,
  version stamps; never blind inserts).
- They run after the database, migrations, seed data and Kafka wiring, and before the HTTP listener binds.
- A hook that throws never blocks `/health` and never crashes boot. It is logged as
  `StartupHookFailed` and the service comes up degraded. Success is `StartupHookCompleted`.
- A startup hook is awaited for at most `LIBRARY_STARTUP_HOOK_BUDGET_MS` (default 30000). After
  that boot proceeds (`StartupHookStillRunning`) while the hook keeps running.
- Shutdown hooks run best effort on SIGTERM and SIGINT, bounded by
  `LIBRARY_SHUTDOWN_HOOK_BUDGET_MS` (default 10000). A killed process runs nothing, so never
  depend on one for correctness.

### Service files in code

On a nodejs service that has at least one service file, `LIB.serviceFiles` exists:
`text(path)`, `json(path)`, `bytes(path)`, `info(path)`, `has(path)`. All are synchronous (no
`await`). An unlisted path throws `ServiceFileNotFoundError`; a missing or altered file throws
`ServiceFileIntegrityError`. Do not name a library module `serviceFiles`. A private file is not secret:
it sits in the repo and in every image built from it. The manifest design is in mind-set.
