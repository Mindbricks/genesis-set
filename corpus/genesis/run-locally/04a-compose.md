# Running and debugging the generated services locally, section 4a: Start the stack: docker-compose, mail and SMS (4, 4a)

One section page of `run-locally.md`. The card [`../run-locally.md`](../run-locally.md) holds
the start sequence and one line per rule (ids `GRL4.<k>` for this page); this page holds the
full text. Read it when a step or a rule of the card sends you here, once per run. "Section N"
in the text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis
page next to the card.

## 4. Start the stack

Two ways. Pick by what you need.

### 4a. The `docker-compose` deploy target (all services, one command)

Ask for it in the build request (`deployTargets`, see [compiler-api.md](../compiler-api.md)). It lands
in every service repo under `deploy/docker-compose/`:

- `docker-compose.yml`, `.env.example`, `.providers.secrets.env.example`, `README.md`.
- Every deployable service of the build, each built from its own repo at `../../../<repo>`
  (the repo you stand in is `../..`), running its DEV slot image.
- Infrastructure by need: PostgreSQL (PostGIS 16) and/or MongoDB 7 by the service's `dbType`;
  Redis 7 and Elasticsearch 9 for every backend service; Kafka 3.7 (KRaft) for all.
  They are reachable inside the compose network only; nothing but the services publishes a port.
  There is no PDF engine and no S3 store: a service that renders PDFs or uses a native bucket
  needs them added (section 4b, "What a native service needs besides the database").
- Every password is a `${VAR}` reference; no secret value is written into the files.

```sh
cd deploy/docker-compose
cp .env.example .env
cp .providers.secrets.env.example .providers.secrets.env
# fill .env: POSTGRES_PASSWORD (and MONGO_PASSWORD), the signing keys per service
# run the README's `(umask 077 && touch ...)` line: it creates the missing keystores
docker compose up --build
```

- Needs Docker Compose 2.24 or later (optional `env_file`). `.env` and `.providers.secrets.env`
  are gitignored.
- Start order: Kafka (healthy), then the one-shot `kafka-init`, which creates every project topic
  listed in `kafka-topics.txt` that the broker does not have yet and exits; then the services; the
  MCP bridge last, once its peers' `/health` says the boot finished. A first start on a fresh Kafka
  volume waits for `kafka-init` (about 20 to 30 s for some 150 topics); later starts create
  nothing. `kafka-init` exiting 0 is normal: `docker compose ps -a` shows it as exited.
- The MongoDB password goes into a connection URL: use a URL-safe one.
- Container env wins over the baked slot file. The stack sets, per service: `DB_HOST`, `DB_PORT`,
  `DB_USER`, `DB_PASSWORD` (or `MONGO_URL`), `REDIS_URL`, `ELASTIC_HOST`, `KAFKA_BROKERS`,
  `KAFKA_ENABLED_IN_DEV=true` (the dev slot keeps Kafka off otherwise), `AUTH_SERVICE_URL` and
  `SERVICE_<NAME>_URL` as `http://<service>:<port>` for peers inside the stack, `NODE_OPTIONS`
  (the heap cap) and, for a nodejs service, `MB_SECRETS_FILE`. The MCP bridge gets the stack's
  `REDIS_URL` too, so its rate limits are shared through Redis.
- The keystore is handed in at run time, never built into an image: each nodejs service's
  `.dev.secrets.env` (at its repo root) is mounted read-only as a compose secret at
  `/run/secrets/<service>.secrets.env`, and `MB_SECRETS_FILE` names that path. Docker refuses to
  start a container whose secret file is missing, so run the README's `touch` line first (it
  creates an empty 0600 file only where none exists). On Linux the images run as uid 1000: a 0600
  keystore owned by another uid is skipped with a log line, and the service starts without it.
- Every container has a memory cap (`mem_limit`): 1024 MB per backend service and 512 MB for the
  MCP bridge, with the V8 heap at 75% of it in `NODE_OPTIONS`; PostgreSQL and MongoDB 512 MB,
  Redis 256 MB, Elasticsearch and Kafka 1024 MB, Mailpit 64 MB. A container over its cap is killed
  (exit code 137 in `docker compose ps -a`) and restarted. Raise a cap in a
  `docker-compose.override.yml` next to the file (the README shows one), never in the generated
  file: the next build rewrites it.
- A peer the build does not include is `${KEY:-}`, an empty line you fill in `.env` if you run
  that peer somewhere else. A missing address shows up later as an inter-service error.
- Provider credentials (payment, mail, storage) are passed to every service from one file. Add the
  keys the other repos list in their own example file. A provider without a credential runs
  degraded; that is expected until you add one.
- Never ask the user to paste a credential into the chat. Ask for it on the local key page instead:
  1. `genesis_requestKey` with a name, a label and where the user gets the key.
  2. Give the user the link it answers.
  3. Check `genesis_listKeys` until the key is set.
  4. `genesis_writeKeyToEnvFile` puts it into the gitignored env file (`.env`,
     `.providers.secrets.env` or another `*.secrets.env`) without the value passing through you.
- The stack runs a `mail-sink` service (Mailpit) and points its services at it
  (`MAILSINK_HOST=mail-sink`, `MAILSINK_PORT=465`): the mail the services cannot deliver, and
  every SMS with no SMS provider (sent to the sink as a mail), lands there. Read it at
  `http://localhost:8025`, or on the project board's Mail tab.
- Compose project name is the codename. Use `docker compose ps` and `docker compose logs -f <service>`
  with the compose service names from `docker-compose.yml`.
- Stop with `docker compose down` (volumes kept); `down -v` wipes the data, which is your decision.

### Mail and SMS while you run locally

A service with no complete email provider sends its mail (verification codes, password resets,
notifications), and an SMS with no SMS provider (as a mail), to its mail sink. The sink is
infrastructure like the database, and its address is a system value of the generated env, never
something to edit:

- **The docker-compose stack (4a)** runs its own `mail-sink` and sets `MAILSINK_HOST=mail-sink` /
  `MAILSINK_PORT=465` for its services.
- **A service run natively (4b):** its `.dev.env` names `MAILSINK_HOST=localhost` /
  `MAILSINK_PORT=10465`, like `DB_HOST=localhost`. Start the same Mailpit the stack runs, with
  its SMTP on that host port:

  ```sh
  docker run -d --name mail-sink -p 8025:8025 -p 10465:465 -e MP_SMTP_BIND_ADDR=0.0.0.0:465 -e MP_SMTP_AUTH_ACCEPT_ANY=true -e MP_SMTP_AUTH_ALLOW_INSECURE=true axllent/mailpit:v1.33.1
  ```

Read the mail at `http://localhost:8025`, or on the project board's **Mail** tab
(`genesis board`), which lists every message with its text and the codes in it; the board
reads the sink and runs none of its own (`GENESIS_MAILPIT_URL` points it at another one).

Never put a real email provider's key into a local env file just to read a code: the sink is
for that. See [pitfalls.md](../pitfalls.md) section 3.
