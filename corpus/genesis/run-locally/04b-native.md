# Running and debugging the generated services locally, section 4b: Start the stack: native, no container runtime (4b, 4c)

One section page of `run-locally.md`. The card [`../run-locally.md`](../run-locally.md) holds
the start sequence and one line per rule (ids `GRL4.<k>` for this page); this page holds the
full text. Read it when a step or a rule of the card sends you here, once per run. "Section N"
in the text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis
page next to the card.

### 4b. One service as a native process (fastest loop)

Use it when you reproduce one service and its siblings run elsewhere.

1. Start the infrastructure the service's `.dev.env` names (`DB_HOST`, `REDIS_URL`, `ELASTIC_HOST`,
   `KAFKA_BROKERS`, or `MONGO_URL`). The simplest source is the same compose file: bring up only
   the infra services (`docker compose up -d postgres redis elasticsearch kafka`), then publish
   their ports yourself if the compose file does not (it does not by default).
2. `npm install` in the repo once, then start it with the process timezone set to UTC:
   `TZ=UTC npm run dev` (or `npm run build` and `TZ=UTC npm run start-dev`; in PowerShell set
   `$env:TZ = 'UTC'` first). A service built with the runtime as a package (no `src/common/`, a
   `"common": "npm:@mindbricks/genesis-common@<version>"` dependency) fetches the runtime from the
   npm registry in this step like any other dependency. A container runs in UTC, a native process
   follows the machine's timezone, and code that reads the local clock (a `timeOfDay` promotion
   rule compares the local hour) disagrees with tests written against UTC. Set `TZ=UTC` before you
   call a native run's date or time failure a defect.
3. Run what the service uses beyond the four infrastructure services (the section "What a native
   service needs besides the database" below).
4. The service binds its own port. Every sibling the request path calls must also be running, on
   its own dev port or in compose, and its address must be in this service's env.
5. Kafka advertises the in-network name `kafka:9092`. A native process on the host cannot resolve
   it unless `kafka` maps to `127.0.0.1` in `/etc/hosts`. Say so when a Kafka-consuming service runs
   natively and does not get its events.

**What a native service needs besides the database.** The generated compose stack carries
PostgreSQL (or MongoDB), Redis, Elasticsearch and Kafka only. A service that uses more has to be
given it, in the compose path as well as natively:

- **Elasticsearch 9.x.** The generated nodejs services use the version 9 client
  (`@elastic/elasticsearch` 9) and the stack runs Elasticsearch 9.0. An 8.x server refuses that
  client's requests, so reads that use Elasticsearch fail as if it were down. Start a 9.x server
  and set `ELASTIC_HOST` to its address (`http://localhost:9200`).
- **Gotenberg 8, for PDF rendering.** A service with a PDF template or a render action posts to
  Gotenberg at `GOTENBERG_URL`. Unset, it falls back to the public demo engine: flaky, and a third
  party that would read your document. Never render real data there.
  `docker run -d --name gotenberg -p 3000:3000 gotenberg/gotenberg:8`, then
  `GOTENBERG_URL=http://localhost:3000`.
- **An S3-compatible store, for a native bucket** (and for a remote bucket that falls back to the
  native store). Any store that serves path-style S3 will do (a SeaweedFS or MinIO container). Set
  `NATIVEBUCKET_ENDPOINT` to its S3 address, put `NATIVEBUCKET_ACCESS_KEY_ID` and
  `NATIVEBUCKET_SECRET_ACCESS_KEY` in the gitignored `.dev.secrets.env`, and create the bucket
  named by `NATIVEBUCKET_DEFAULT_BUCKET` (default `<codename>-native`) in the store first:
  a missing bucket answers `503 BUCKET_NOT_FOUND`. `NATIVEBUCKET_REGION` defaults to `us-east-1`.
  Set `NATIVEBUCKET_PUBLIC_PRESIGN_BASE` to an address the client can reach (on one machine, the
  same URL as the endpoint): without it `/upload-url` answers
  `503 NATIVE_BUCKET_PUBLIC_PRESIGN_BASE_MISSING` (use the through-server `/upload`), and on a
  nodejs service downloads stream through the service instead of redirecting. Without the key
  pair the service still starts; file operations answer `503 BUCKET_PROVIDER_NOT_CONFIGURED` and `/health` shows
  `nativeBucketStore` as degraded.
- **The machine-token mint needs no `FRAMEWORK_URL`.** A build from the Compiler API has none
  (none is emitted). The test transport's mint asks the target service for its build language at
  the address the peer-token check already uses (`SERVICE_<NAME>_URL`, `AUTH_SERVICE_URL` for the
  login service), so set those addresses and nothing else. A service built before that lookup
  existed answered a mint with `422 TEST_TRANSPORT_TARGET_UNVERIFIED` when `FRAMEWORK_URL` was
  unset: rebuild it. A peer pinned by `SERVICE_<NAME>_PUBLIC_KEY_PEM` is still refused (see
  [testing.md](../testing.md)).

### 4c. No container runtime on the machine

Both ways above need a container runtime for the infrastructure. Check it first:
`docker info` (or `docker compose version`). When it is missing or the daemon is not running,
do not guess. Tell the user and offer the two ways below.

**1. Install a runtime (recommended).**

The user installs it; the installer asks for an administrator password and a licence acceptance,
which are the user's to give. You may name the download page or prepare the package-manager
command; run it only when the user says so, and never type their password.

| OS | Runtime | Notes |
|---|---|---|
| macOS | OrbStack (`brew install --cask orbstack`) or Docker Desktop | OrbStack is lighter; it is paid for commercial use. |
| Linux | Docker Engine from the distribution's or Docker's packages | The user then joins the `docker` group or uses `sudo`. |
| Windows | Docker Desktop with the WSL 2 backend | Run the stack inside WSL 2. |

- Docker Desktop is paid for larger companies (its subscription terms decide); say so, and
  let the user choose.
- After the install: start the runtime and run `docker info` again. Then continue with 4a or 4b.

**2. One service natively, with the database only.**

Only the database is critical at boot (section 6). Redis, Elasticsearch and Kafka are optional,
so one service can run with just a PostgreSQL (or MongoDB) and no container at all.

1. **A database.** Either one installed on the machine (for example `brew install postgresql@16`
   and `brew services start postgresql@16`) or a hosted one the user creates in their own
   account.
2. **Its address.** Put `DB_HOST`, `DB_PORT`, `DB_USER` and `DB_PASSWORD` (for MongoDB,
   `MONGO_URL`) in the gitignored `.dev.secrets.env` or in the shell environment. Both win over
   the committed `.dev.env` (section 2), which you never edit. The service creates its own
   database on the server.
3. **Start it.** `npm install`, then start with `TZ=UTC` as in 4b.

Say what is missing before you report anything:

- Without Redis there is no cache.
- Without Elasticsearch the reads that use it answer `503 ELASTIC_UNAVAILABLE`.
- Without Kafka no event is published or consumed, so event-driven flows and their tests cannot
  pass.

A test that needs a missing dependency is reported as skipped with the reason, never as passed.
