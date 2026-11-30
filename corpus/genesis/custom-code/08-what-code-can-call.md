# Extending the generated code: custom code, section 8: What custom code can call

One section page of `custom-code.md`. The card [`../custom-code.md`](../custom-code.md) holds
the central rules and one line per rule (ids `GCC8.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

## What custom code can call (nodejs)

Import aliases, resolved at compile time, at run time and under test:

| Alias | Is |
|---|---|
| `common` | the framework runtime barrel |
| `dbLayer` | per-data-object CRUD helpers generated from this service's `dataObjects[]` |
| `models` | raw Sequelize or Mongoose models (advanced; skips indexing, events, soft delete) |
| `apiLayer`, `controllers`, `agentLayer` | internal runtime; rarely imported by hand |
| `bucketLayer` | bucket layer; `bucketLayer/bucket-router` exports `readBucketObject`, `writeBucketObject`, `deleteBucketObject` |

There is no `serviceCommon` package and no such alias. `ServicePublisher` and `ElasticIndexer`
ship from `common`. Code that imports `serviceCommon` must import from `common`.

Useful `common` exports: `ServicePublisher` (Kafka event with the caller's session:
`new ServicePublisher(eventName, data, session, requestId).publish()`), `KafkaListener`,
`dbEventTopic`, `ServiceIndexer`, `fetchRemote*`, `getRedisClient`, `EntityCache`,
`QueryCache` and `QueryCacheInvalidator`, `getLogger`, `newUUID`, `runMScript`, and the
Ed25519 helpers `signServiceToken` / `verifyServiceToken`. There is no OpenAI or Stripe client
export: AI and payments go through their blueprint settings. The authoritative export list is the
runtime the service carries: `src/common/index.ts` in the service repo, or, for a service that
takes the runtime as the npm package (a `"common": "npm:@mindbricks/genesis-common@<version>"`
dependency, no `src/common/`), `node_modules/common/index.d.ts` after `npm install`; check there
before relying on a name.

Two helpers live on the API manager, so MScript and arrow functions reach them as `this.*`:
`this.hashPassword(plain)` (bcrypt, cost 10) and `this.hashCompare(plain, hashed)`. Both return
Promises; inside a larger expression write `await` yourself, or the design is refused with
`MSCRIPT_ASYNC_HELPER_NOT_AWAITED`.

### `dbLayer` helpers

Always prefer `dbLayer` to `models`. For an object `order` the names are `<operation><Order>`:

- writes: `createOrder(data, context?)`, `createBulkOrder(rows, context?)`,
  `updateOrderById(id, data, context?)`, `updateOrderByIdList(ids, data, context?)`,
  `updateOrderByMQuery(data, mQuery, context?, includeArchived?)` (data clause FIRST),
  `deleteOrderById(id, context?)`, `deleteOrderByMQuery(mQuery, context?, includeArchived?)`;
- reads: `getOrderById`, `getOrderByMQuery`, `getOrderAggById`, `listOrder`, `listOrderByMQuery`
  (alias `getOrderListByMQuery`), `countOrder`, `getOrderStatsByMQuery`, `getIdListOfOrderByField`,
  `getIdPageOfOrder`, plus `getOrderBy<Field>` for each indexed non-key field.

Rules worth knowing:

- Two families, one suffix apart. `listOrder`, `countOrder`, `getOrderByQuery` and
  `deleteOrderByQuery` take a raw driver `where`; MQuery `$` operators fail there on a SQL service.
  Only the `*ByMQuery` family lowers MQuery. Validation refuses the raw form in library and edge code
  with `LIB_DBLAYER_RAW_WHERE_USES_MQUERY`. `getOrderListByMQuery` takes a bare MQuery and returns an
  array, not `{ rows, count }`. The `*ByQuery` helpers are deprecated.
- Return shapes: `createOrder` gives `{ success, data?, error?, existing? }`. `updateOrderById`
  gives `{ success, affectedRows, data }` and answers `success: false` (it does not throw) when no live row
  matches. `deleteOrderById` gives the deleted row, or `null`; there is no `success` flag.
- Stats: `getOrderStatsByMQuery(mQuery, stats?, bucketBy?)`. `stats` is an ARRAY (`'count'`,
  `'sum(f)'`, `'avg(f)'`, `'min(f)'`, `'max(f)'`). Without `bucketBy` the result is a flat object
  keyed `op-field` (`{ count, 'sum-total' }`, an object even for one stat). With `bucketBy` it is an
  array of buckets, each with `count`.
- `context` is `{ session?, requestId? }`. Pass the caller's so the Kafka events carry the session.
  Omit it for cron and system work.
- A bulk or by-query update or delete with no selector besides `isActive` (after the soft-delete gate is
  waived) is refused.
- All delete helpers honour `onDeleteAction` relations; a live `restrict` child refuses the delete
  with 409 `RELATION_RESTRICTED`.
- Soft delete: with it on, a delete flips `isActive` to false and stamps `_archivedAt`; reads hide
  those rows unless `includeArchived` is true. Without it, a delete removes the row.
- `dbLayer` skips the Business API permission and validation chain. Use it only on paths that have
  made their own checks (an edge function with explicit authorization, a cron library call). In a
  Business API use the CRUD actions.

Every write is followed by, in order: the Elasticsearch index write (awaited for at most
`ELASTIC_PROJECTION_WAIT_MS`, default 3000; a timeout is logged `ElasticProjectionWaitExpired` and is
not fatal), the `elastic-index-<codename>_<object>-<verb>` event, and the
`<SERVICE_CODENAME>-dbevent-<objectname>-<verb>` event (always emitted). A failed index or publish
never rolls back the database write. Because the db event is published after the index attempt, a
consumer that re-reads the projection normally sees the new row.

Example (library function for a cron API):

```js
const { listOrder, updateOrderByIdList } = require('dbLayer');
const { Op } = require('sequelize');

module.exports = async function closeStaleOrders(cutoffDate, context) {
  const { rows } = await listOrder({
    where: { status: 'awaiting_payment', createdAt: { [Op.lt]: cutoffDate } },
    limit: 1000,
  });
  if (rows.length === 0) return { closed: 0 };
  const result = await updateOrderByIdList(rows.map(r => r.id), { status: 'canceled' }, context);
  return { closed: result.count };
};
```
