# Extending the generated code: custom code, section 9: Reading another service's data

One section page of `custom-code.md`. The card [`../custom-code.md`](../custom-code.md) holds
the central rules and one line per rule (ids `GCC9.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

## Reading another service's data

Never read another service's database. Read its Elasticsearch projection instead; every
`dbLayer` write keeps it current. Pick by call site:

| Where | Use |
|---|---|
| Inside a Business API | `InterserviceCallAction` for one typed call, or a static join that copies the field at write time |
| Inside a BFF data view | the view's `joins[]` |
| Library, edge or cron code | `ServiceIndexer` or `fetchRemote*` from `common` |

Rules for code you write:

- `new ServiceIndexer('User', session, requestId)` takes the bare object name; it adds the project
  codename (`<codename>_user`). `session` and `requestId` are only diagnostic context. They do not
  filter the read.
- Read methods: `getById`, `getOne`, `getByPage(from, size, query?, sort?, cached?)`, `getCount`
  (each takes `{ onError: 'throw' }`), `getAggregations` (degrades to `null`), `rawSearch` (always
  throws), `checkIndexState()` (`present`, `absent`, `unknown`). By default a failure degrades to
  `null`, `[]` or `0`, which is indistinguishable from "nothing there". Pass `onError: 'throw'`, use
  the `*WithStatus` helpers (`{ data, failure }`), or check `checkIndexState()` whenever the degraded
  value is an answer you act on. An unconfigured Elasticsearch client still returns the empty value
  even with `onError: 'throw'`.
- The context is the LAST argument, after every optional positional one:
  `fetchRemoteObjectByMQuery(object, query, ctx?)`,
  `fetchRemoteObjectByElasticQuery(object, elasticQuery, ctx?)`,
  `fetchRemoteListByMQuery(object, query, from = 0, size = 100, sort = null, ctx?)`,
  `fetchRemoteListByElasticQuery(object, elasticQuery, from = 0, size = 100, sort = null, ctx?)` and
  `fetchRemoteStatsByMQuery(object, query, stats = ['count'], bucketBy?, ctx?)`. A list call written
  `fetchRemoteListByMQuery(name, query, ctx)` passes the context as `from`; write
  `fetchRemoteListByMQuery(name, query, 0, 100, null, ctx)`. `ctx` is
  `{ session?, requestId?, includeArchived?, textFields? }`. The plain helpers collapse "absent" and
  "not answered" into `null` or `[]`; the `*WithStatus` variants take the same arguments and answer
  `{ data, failure }`.
- Not tenant-scoped. The index is namespaced by the project codename only and the session is never
  consulted on a read. Add the tenant column to your query yourself, failing closed:
  `convertMQueryToElasticQuery({ companyId: api.callerTenantId ?? null, status: 'active' })`, where
  `api` is the API manager the library function was handed (`LIB.fn(this)`). `callerTenantId` is the
  effective tenant of the call: the user session's tenant, a machine call's signed `callerTenantId`
  claim, or the resolved tenant header, the same value the framework pins its own reads to. Do not
  read `session.companyId` (a machine call has no user session) or `api.companyId` (a same-named
  parameter of the API replaces it). The runtime context card
  (`guides/business-apis/runtime-context.md`) lists what each caller puts where.
- Not access-scoped. Every data object is projected, whatever its `dataObjectAccess`, and the
  owner's Business API gates (such as `ownershipCheck`) do not run. For a read that must honour the
  owner's rules, or must see the database, use an `InterserviceCallAction` to the owner's API.
  Custom reads also add no moderation gate: filter on `moderationStatus` yourself.
- Rows from `fetchRemote*` never carry a property the project marks `hashed` or `isSecret`.
- Paginate every list read. Prefer one `getByPage` or aggregation to a loop of `getById`.
- Cross-service reads are async. Wrap them in a library function and call it through a
  `FunctionCallAction`; do not inline them in MScript.
- The `projection-index-missing` reason: the owning service never indexed that object, or its
  Elasticsearch bootstrap or startup sync failed. Read the owner's boot log for `[SMART-SYNC]` lines, fix the
  cause, restart the owner (its startup sync rebuilds an absent or empty index). A row inserted
  straight into the database by a script is not projected until the next rebuild. Other reasons:
  `elastic-not-configured`, `invalid-arguments`, `query-conversion-failed`, `result-window`,
  `partial-timeout`, `transport-error`.
- A cross-service `FetchObjectAction` that cannot be answered logs `RemoteFetchNotAnswered` and
  answers 503 when required (it is fail-closed: a gate behind it does not run).
