# Running and debugging the generated services locally

This page is for the moment after a build: the service repos are checked out and you want to start
them, reach one, read its health, reproduce a failure and decide who owns the fault. Everything runs
on your machine with your own tools. Genesis never runs or deploys anything for you. For shipping
to a real slot see [deploy.md](deploy.md); for the build answers see [compile-results.md](compile-results.md).

**This file is the card.** It holds the start sequence, the health reading, the checklist and every
rule as an id (`GRL<section>.<k>`) and one line. Each section's full text is a page in
`run-locally/` next to this file. Read the card once; open a page when a step or a rule needs its
detail (a variable, a port, a table), each page at most once per run.

| Page | Open it when |
|---|---|
| [`01`](run-locally/01-what-you-have.md) | the repos, env files, images |
| [`02`](run-locally/02-env-resolution.md) | a value is not what the file says |
| [`03`](run-locally/03-ports-and-keys.md) | dev ports, signing keys, peer tokens |
| [`04a`](run-locally/04a-compose.md) | the docker-compose stack; mail and SMS |
| [`04b`](run-locally/04b-native.md) | one service natively; no container runtime |
| [`05`](run-locally/05-resources.md) | RAM, ports, one heavy job |
| [`06`](run-locally/06-health.md) | reading `/health`, boot codes |
| [`07`](run-locally/07-late-dependencies.md) | a dependency starts late; retry env |
| [`08`](run-locally/08-reproduce.md) | reproducing a failure |
| [`09`](run-locally/09-whose-fault.md) | who owns the fault, where the fix goes |
| [`10`](run-locally/10-checklist.md) | the checklist |

## Start sequence

1. Check out every service repo side by side, at the commit of the build you debug.
2. `docker info`; no runtime: tell the user, offer the two ways of 4c (GRL4.11).
3. Check RAM (6 GB for Docker) and free the dev ports (section 5).
4. Compose: in `deploy/docker-compose/`, `cp .env.example .env`, the same for
   `.providers.secrets.env.example`, fill passwords and one Ed25519 key + key id per service, run
   the README's `touch` line, `docker compose up --build`. Native: section 4b, `TZ=UTC npm run dev`.
5. Credentials through `genesis_requestKey` and `genesis_writeKeyToEnvFile`, never the chat.
6. Wait for health: `boot.state: ready` and `readiness.ready: true` on every service.

`GET /health` answers 200 in every boot state: liveness only. Read `readiness.ready`,
`readiness.schema`, `boot.state` (`starting`, `ready`, `degraded`) and `boot.bootErrors[]`
(`step`, `code`, `critical`, `retryable`). While starting every route answers `503 SERVICE_STARTING`;
a failed critical step `503 SERVICE_DEGRADED`, the cause only in `/health` and the log.

## Checklist (section 10)

- Checkouts at the build's commit; runtime, RAM and ports checked, or 4c chosen with the user.
- `.env` filled: passwords, one Ed25519 key and key id per service.
- Every service `ready`, not just 200 OK.
- Failure reproduced with the same symptom, or reported as not reproduced.
- Owner decided (blueprint, custom code, compiler, deployment); the fix routed there.
- Stack stopped, or the running state reported.

## Rules (id and one line; the page holds the full text)

### 1. What you have: [`01-what-you-have.md`](run-locally/01-what-you-have.md)

- **GRL1.1 Never edit generated files.** The next build overwrites them; extend through custom code.
- **GRL1.2 Keystore.** `.<slot>.secrets.env` is gitignored and never in an image.
- **GRL1.3 Pull before you debug.** An older checkout cannot reproduce a newer failure.

### 2. Env resolution: [`02-env-resolution.md`](run-locally/02-env-resolution.md)

- **GRL2.1 Order.** Process env > keystore (`MB_SECRETS_FILE`) > `.<slot>.env`.
- **GRL2.2 Slot.** `SERVICE_CONFIG`, default `test`; `npm run dev` is `dev`.
- **GRL2.3 Print first.** A key that looks ignored: print what the process holds.
- **GRL2.4 Never copy a secrets file.** Into a commit, an issue, a log.

### 3. Ports and signing keys: [`03-ports-and-keys.md`](run-locally/03-ports-and-keys.md)

- **GRL3.1 Dev ports.** Auth 3001, bff 3002, ... business 3050+; check `HTTP_PORT`.
- **GRL3.2 Signing key.** One Ed25519 key per service (`SERVICE_PRIVATE_KEY_PEM`, `SERVICE_KID`).
- **GRL3.3 Peer tokens.** Read from the peer's address; `SERVICE_<NAME>_PUBLIC_KEY_PEM` pins.

### 4a. docker-compose and mail: [`04a-compose.md`](run-locally/04a-compose.md)

- **GRL4.1 Ask for the target.** `deployTargets: ["docker-compose"]` writes `deploy/docker-compose/`.
- **GRL4.2 Start order.** Kafka, `kafka-init` (exits 0), services, the MCP bridge last.
- **GRL4.3 Keystore at run time.** A compose secret; run the `touch` line first.
- **GRL4.4 Memory caps.** Raise one in `docker-compose.override.yml`, never the generated file.
- **GRL4.5 Credentials.** Never in the chat: `genesis_requestKey`, `genesis_listKeys`, `genesis_writeKeyToEnvFile`.
- **GRL4.6 Mail sink.** Mailpit at `http://localhost:8025` or the board Mail tab; never a real key to read a code.

### 4b. Native, and no container runtime: [`04b-native.md`](run-locally/04b-native.md)

- **GRL4.7 Native.** Infra from compose, `npm install`, `TZ=UTC npm run dev`, siblings running.
- **GRL4.8 Kafka name.** `kafka` -> `127.0.0.1` in `/etc/hosts`.
- **GRL4.9 Beyond the database.** Elasticsearch 9.x, Gotenberg 8, an S3 store for a native bucket.
- **GRL4.10 No FRAMEWORK_URL.** The mint needs only the peer addresses.
- **GRL4.11 No runtime.** Install one (the user, their password) or the database only; say what is missing.
- **GRL4.12 Missing dependency.** A test that needs it is skipped with the reason.

### 5. Resources: [`05-resources.md`](run-locally/05-resources.md)

- **GRL5.1 Before up.** About 3 GB of infra; free ports; one heavy job; report what runs.

### 6. Health: [`06-health.md`](run-locally/06-health.md)

- **GRL6.1 Alive is not ready.** Nothing runs until `ready` and `readiness.ready`.
- **GRL6.2 Never exits.** A boot error logs and keeps answering.
- **GRL6.3 Schema failed.** `SchemaBootstrapFailed`: fix the database or design, rebuild.
- **GRL6.4 No business probes.** The health body, then the suite.
- **GRL6.5 No admin console.** Do those jobs on your own infrastructure.

### 7. Late dependencies: [`07-late-dependencies.md`](run-locally/07-late-dependencies.md)

- **GRL7.1 Heals alone.** Kafka and Elasticsearch retry forever; alert on the verdict lines.

### 8. Reproduce a failure: [`08-reproduce.md`](run-locally/08-reproduce.md)

- **GRL8.1 Capture.** The call, the response, its `requestId` and log line.
- **GRL8.2 Same symptom.** Or the setup differs: stop until they match.

### 9. Whose fault: [`09-whose-fault.md`](run-locally/09-whose-fault.md)

- **GRL9.1 Owners.** Blueprint, custom code, you, compiler, deployment.
- **GRL9.2 Compiler report.** Job id, repo, commit, file, input, log line.
- **GRL9.3 Never.** A generated-file fix; a weakened test; a local edit as the fix.

### 10. Checklist: [`10-checklist.md`](run-locally/10-checklist.md)

- **GRL10.1 Checklist.** The list above, verbatim on the page.
