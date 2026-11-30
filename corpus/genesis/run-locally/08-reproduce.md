# Running and debugging the generated services locally, section 8: Reproduce a failure

One section page of `run-locally.md`. The card [`../run-locally.md`](../run-locally.md) holds
the start sequence and one line per rule (ids `GRL8.<k>` for this page); this page holds the
full text. Read it when a step or a rule of the card sends you here, once per run. "Section N"
in the text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis
page next to the card.

## 8. Reproduce a failure

1. Capture the failing call exactly: method, path, body, which actor, the response (`status`, the
   error code and message) and its `requestId`. Find the log line with the same `requestId`: it
   names the stage and the generated file that threw. Keep the excerpt as the comparison target.
2. Confirm the commit: the checkout you run is the commit of the build you are debugging.
3. Decide the running set: every sibling the request path calls must run too. An inter-service error
   that your original failure did not show is your setup, not the defect.
4. Bootstrap identity locally: the service seeds its bootstrap super admin from the env it booted
   with; the password is the one in your blueprint or `$ENV:` reference. Customer and staff actors
   come from your own register, verify, login and role-grant calls.
5. Replay the one failing case, ideally from your test suite ([testing.md](../testing.md)), not by hand.
   Same error and same stack in the local log means reproduced. A different symptom means your local
   setup differs (env, data, a missing sibling); do not go on until they match.
6. Instrument on a throwaway copy: log the assembled `dataClause` / `whereClause` in the api manager
   the stack names, run `node --inspect`, rerun the one case. Narrow it to one of three owners
   (section 9).
7. Read logs the same way each time: native, the process stdout; compose, `docker compose logs -f`.
   Quote the original line and the local line together.
8. Inspect state directly when the log is not enough: query the service's database, its Redis keys,
   its Kafka topic or Elasticsearch index with your own client against the local infrastructure.
   Compose publishes no infra ports by default, so run the client inside the network
   (`docker compose exec <infra> ...`).

Payment and subscription runtime checks (webhook, mock provider, state ladder) have their own
ladders: follow the Genesis additions in the `genesis/procedures/` folder of this corpus (the
payment and subscription files, and its index) instead of repeating them here.
