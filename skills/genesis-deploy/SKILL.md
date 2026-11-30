---
name: genesis-deploy
description: Deploy the services the Genesis compiler generated, with the user's own login on the target - the docker-compose stack, Railway, Fly.io and Render - from the deploy files a Genesis build writes into each service (deploy/<target>/), and deploy the frontend app, whose deploy config you write yourself for the target the user picks. Use it when the user wants the generated backend or the frontend running somewhere: a server, Railway, Fly.io, Render, a static host. Genesis never deploys; this skill tells you how the user's own tools do it. Do not use it to compile (genesis-compiler-api) or for a local test run (genesis-run-and-test).
---

# Deploying the generated services

**Genesis never deploys.** It writes the deploy files; you run the deploy with the user's own
login on the target. No deploy token or platform credential ever goes to Genesis, into the
blueprint, into a project file or into a commit.

For: the backend on docker-compose, Railway, Fly.io or Render, and the frontend app on a host the
user picks. Not for: compiling (genesis-compiler-api), a local test run (genesis-run-and-test).

## Documents

- Read `{{MIND_SET}}/guides/core-rules.md` once; the rules below are cited by id.
- `{{CORPUS}}/genesis/deploy.md` fully first. Each target folder has a generated `README.md` for
  that service and build: read it before you run anything; where it and the guide differ, it
  wins.

Deploy from the service's repository when the build pushed it (a build with a `target`), or from
a service delivered with `genesis_deliverService`; the build must have asked for the deploy
target. Where delivery is turned off for the account (`GENESIS_DELIVERY_NOT_ENABLED`) there is
nothing to deploy yet: tell the user, and do not write the files by hand.

## Steps

1. **The target was built:** `genesis_buildService` with `deployTargets` (for example
   `["docker-compose", "railway"]`, genesis-compiler-api); the job's `deployArtifacts` says
   `emitted` or `skipped` per target.
2. **Prepare** one Ed25519 signing key and key id per service, the provider credentials the
   service lists, and the peer addresses the target does not wire itself. A key host you stand up
   for a service outside the build serves the JWKS shape with `mbLanguage` (deploy.md, "How the
   services trust each other"). Secrets go into the target's secret variables or a gitignored
   file (CR4, CR19):
   - a local file: `genesis_requestKey`, the user saves it, `genesis_writeKeyToEnvFile`;
   - a hosting target: the user enters it in the target's own secret settings.
3. **Deploy** with the target's own tools and the user's own login (deploy.md, sections 3 to 6).
   A sign-in is the user's to do; never handle their password.
4. **Verify** on the target: the deploy log, then `/health` ready on the public address
   (GRL6.1). Never report a deploy you did not see succeed.
5. `GENESIS_UNKNOWN_DEPLOY_TARGET`: say the target is not available; never hand-write its config
   as if Genesis had generated it.

## The frontend

Genesis writes no frontend deploy files (deploy.md section 7):
1. Agree the target with the user (a static host, or a web-server container next to the stack).
2. Write the config in the app, never in the generated docs set; the API host is a build-time
   setting per environment; no secret in the frontend build.
3. Set `FRONTEND_URL` on every backend service to the frontend's address; other origins go into
   `ALLOWED_ORIGINS`, the frontend's own too where `CORS_CONTROL_ACTIVE=true`.
4. Deploy with the user's login; verify in a browser: the page loads, a sign-in works, an API
   call succeeds with no CORS error.

## Done when

Every service deployed answers ready on its public address, reported per service with the
address and the health verdict.
