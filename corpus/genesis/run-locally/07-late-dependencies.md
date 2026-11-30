# Running and debugging the generated services locally, section 7: Dependencies that start late

One section page of `run-locally.md`. The card [`../run-locally.md`](../run-locally.md) holds
the start sequence and one line per rule (ids `GRL7.<k>` for this page); this page holds the
full text. Read it when a step or a rule of the card sends you here, once per run. "Section N"
in the text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis
page next to the card.

## 7. Dependencies that start late

A cold start where the database is a second behind is normal; the service heals without a restart.

- Kafka, Elasticsearch: unbounded background retry, boot never blocked. Env: `KAFKA_RECONNECT_INTERVAL_MS`
  (5000) and `KAFKA_RECONNECT_MAX_INTERVAL_MS` (60000); `ELASTIC_RECONNECT_INTERVAL_MS` (5000) and
  `ELASTIC_RECONNECT_MAX_INTERVAL_MS` (60000). A literal `0` on a `*_MAX_INTERVAL_MS` opts out.
  `/health` echoes `{connected, reason?}` for each, so "still converging" differs from "misconfigured".
- Redis, Postgres: a short bounded retry inside boot (`REDIS_RECONNECT_*`, `DB_RECONNECT_*`; defaults
  3 attempts, 1s initial, 8s cap; `*_MAX_ATTEMPTS=1` tries once; the budget is capped at 20). When it is
  spent, Postgres runs degraded and the boot supervisor retries in the background
  (`BOOTSTRAP_RETRY_INTERVAL_MS` 5000 rising to `BOOTSTRAP_RETRY_MAX_INTERVAL_MS` 60000).
- Blank, negative or non-decimal values count as unset; intervals have a 1000 ms floor.
- Close budgets (`DB_CLOSE_TIMEOUT_MS`, `ELASTIC_CLOSE_TIMEOUT_MS`, `KAFKA_CLOSE_TIMEOUT_MS`,
  `REDIS_CLOSE_TIMEOUT_MS`, `MONGO_CLOSE_TIMEOUT_MS`, default 5000) only matter for slow shutdowns.
- Retry lines are `warn`, not `error`; the verdict lines to alert on are `redisStartFailed`,
  `postgresStartFailed` and `BootstrapDegraded`. A permanent Kafka/Elasticsearch outage logs one loud
  line about every tenth attempt once the backoff has settled.
- Shutdown on `SIGTERM` is graceful and exits 0; that is the only exit.
