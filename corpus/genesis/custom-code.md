# Extending the generated code: custom code

This page is for the moment a blueprint needs behaviour that its patterns cannot express. It says
where custom code lives, how the compiler turns it into the generated service, what it can call at
run time, and what survives a rebuild. How to design the library and edge patterns themselves is
in mind-set (`procedures/blueprint-authoring/08-library-functions.md`, section "Library functions"
of the authoring procedure); this page covers
what the compiler does with them. Related pages: [compiler-api.md](compiler-api.md),
[compile-results.md](compile-results.md), [testing.md](testing.md), [pitfalls.md](pitfalls.md).

**This file is the card.** It holds the central rules, the four escape hatches, what custom code
can call, and every rule as an id (`GCC<section>.<k>`) and one line. Each section's full text is a
page in `custom-code/` next to this file. Read the card once; open a page when a rule needs its
detail (a signature, a table, an example), each page at most once per run.

| Page | Open it when |
|---|---|
| [`01`](custom-code/01-central-rules.md) [`02`](custom-code/02-escape-hatches.md) | the central rules; choosing a hatch |
| [`03`](custom-code/03-lib-and-api.md) | calling `LIB` or `API` |
| [`04`](custom-code/04-library-functions.md) | a library function, a hook, service files |
| [`05`](custom-code/05-edge-controllers.md) | an edge controller; another language |
| [`06`](custom-code/06-native-mscript.md) [`07`](custom-code/07-guarded-writes.md) | a native expression; a hook writing another row |
| [`08`](custom-code/08-what-code-can-call.md) | aliases, `common` exports, `dbLayer` helpers |
| [`09`](custom-code/09-other-services-data.md) | reading another service's data |
| [`10`](custom-code/10-packages.md) [`11`](custom-code/11-names.md) [`12`](custom-code/12-testing.md) | packages; generated names; tests |

| Hatch | Scope |
|---|---|
| MScript | one pattern field; the only portable one |
| `ArrowFunctionAction` | one step of one Business API, 1 to 10 lines |
| `ServiceLibrary` function | reused logic, `LIB.<moduleName>(...)`, the service's language |
| `EdgeController` + edge function | a whole REST or Kafka route outside the workflow |

| Custom code can call (nodejs) | |
|---|---|
| `LIB`, `API` | globals: library modules; internal-call APIs (`await API.<apiName>(params)`) |
| `common` | the runtime: `ServicePublisher`, `ServiceIndexer`, `fetchRemote*`, `getLogger`, ... |
| `dbLayer` | `<operation><Model>` CRUD helpers (prefer to `models`) |
| `models`, `bucketLayer` | raw models (skip index and events); bucket read / write |

## Rules (id and one line; the page holds the full text)

### 1. The central rules: [`01-central-rules.md`](custom-code/01-central-rules.md)

- **GCC1.1 In the blueprint.** `moduleBody` fields; change the blueprint and compile again.
- **GCC1.2 Never edit a generated file.** It is overwritten and counted.
- **GCC1.3 Added files survive.** `service-files/` is yours.
- **GCC1.4 Service-file bytes.** In your repo; builds skip them today.
- **GCC1.5 Full privileges.** No sandbox: review it like shipped code.

### 2. Escape hatches: [`02-escape-hatches.md`](custom-code/02-escape-hatches.md)

- **GCC2.1 Lowest layer.** That carries the requirement; persisted data is declared.

### 3. LIB and API: [`03-lib-and-api.md`](custom-code/03-lib-and-api.md)

- **GCC3.1 Inside the function.** Never at module load.
- **GCC3.2 System caller.** Gates bypassed: the code enforces access.

### 4. Library functions: [`04-library-functions.md`](custom-code/04-library-functions.md)

- **GCC4.1 Body per language.** A missing one is a stub that throws.
- **GCC4.2 One export.** `NO_EXPORT` otherwise.
- **GCC4.3 Declare publishes.** Or `KAFKA_TOPIC_NO_PRODUCER`.
- **GCC4.4 Hooks idempotent.** Never block boot.

### 5. Edge controllers: [`05-edge-controllers.md`](custom-code/05-edge-controllers.md)

- **GCC5.1 No cron.** `EDGE_CRON_NOT_SCHEDULED`.
- **GCC5.2 Path.** Under `/edge`; never write the prefix.
- **GCC5.3 Auth.** Enforced by the adapter.
- **GCC5.4 Other languages.** Native bodies, never bridged.

### 6. Native MScript: [`06-native-mscript.md`](custom-code/06-native-mscript.md)

- **GCC6.1 Portable js.** For several languages.

### 7. Guarded writes: [`07-guarded-writes.md`](custom-code/07-guarded-writes.md)

- **GCC7.1 Compare before writing.** Keep the order key with the reference.

### 8. What code can call: [`08-what-code-can-call.md`](custom-code/08-what-code-can-call.md)

- **GCC8.1 No serviceCommon.** Import from `common`.
- **GCC8.2 dbLayer first.** Only `*ByMQuery` takes MQuery.
- **GCC8.3 Own checks.** `dbLayer` skips the API gates.

### 9. Another service's data: [`09-other-services-data.md`](custom-code/09-other-services-data.md)

- **GCC9.1 Projection only.** Never its database.
- **GCC9.2 Not tenant-scoped.** Add `callerTenantId`, fail closed.
- **GCC9.3 Not access-scoped.** Moderation and owner gates do not run.

### 10. Packages: [`10-packages.md`](custom-code/10-packages.md)

- **GCC10.1 Per manager.** `packages[]` per language.

### 11. Names: [`11-names.md`](custom-code/11-names.md)

- **GCC11.1 Read the generated files.** Before you call a name.

### 12. Testing: [`12-testing.md`](custom-code/12-testing.md)

- **GCC12.1 Collected tests.** `__tests__/**/*.test.ts` and `*.spec.ts` only.
