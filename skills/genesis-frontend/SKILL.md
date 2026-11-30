---
name: genesis-frontend
description: Build the frontend of a genesis project from the frontend prompt docs the Genesis compiler generates (the frontend service), one step at a time with subagents, following the frontend spec and the chosen design system. Use it when the user wants the frontend, the web app, the UI or the screens of a genesis project built or extended. Do not use it to design the backend (the mind-set openappl-blueprint-* skills), to compile (genesis-compiler-api) or to choose the design system (genesis-design-system, which this skill calls first).
---

# Building the frontend from the prompt docs

The Genesis compiler generates a **frontend service** next to the backend services: a briefing
package, not an app. It holds the prompt catalog (`docs/NN-<slug>.md`, index `docs/README.md`),
the architect documents (`docs/architect/`) and `project.json` (every API of every service, with
request and response shapes). The app is written into the same folder: its files are the
user's, and every later delivery keeps them and replaces only the generated set.

For: building or extending the frontend of a genesis project, step by step with subagents. Not
for: the backend design (mind-set), compiling (genesis-compiler-api), choosing the design system
(genesis-design-system, which this skill calls first).

## Documents

- Read `{{MIND_SET}}/guides/core-rules.md` once; the rules below are cited by id.
- Delivery and the manifest rule: the card `{{CORPUS}}/genesis/compiler-api.md` (GCA5.4, GCA7.3,
  GCA7.4); its pages on demand (CR22).
- Yours, in this order, never a subagent's: `<frontend folder>/README.md` (no mock data for a
  screen whose API exists; every screen reads and writes a real API; the reading order is not the
  scope), `docs/README.md` (tiers, the minimal read-first set per service), `docs/architect/`,
  `design/frontend-spec.md`, `design/DESIGN_SYSTEM.md`. Never the whole catalog front to back:
  one service with its reference docs runs past 100k tokens.

## Before you start

1. The backend is compiled (genesis-compiler-api).
2. The frontend service is compiled (`genesis_buildService`, `serviceName: "frontend"`) and
   delivered (`genesis_deliverService` into `<project>/<codename>-frontend-service/`).
   `GENESIS_DELIVERY_NOT_ENABLED`: no prompt docs on this machine; tell the user and stop, never
   write the frontend from memory.
3. `design/DESIGN_SYSTEM.md` exists, or run genesis-design-system now.
4. `design/frontend-spec.md` (also in `docs/architect/frontend-spec.md`).

## Steps

Record them in `design/frontend-progress.md` (Step, Docs, Status: waiting, in progress, done,
blocked; Notes), updated at each start and end; the user follows it on the board's Frontend tab.

1. **Scaffold** (yours): the stack from the spec (else ask once, propose React + Vite +
   TypeScript); the design tokens in one theme; one API client whose host is a build-time setting
   joined to `project.json` `info.baseUrl`; the auth flow of the start tier; routing and layout.
2. **One step per business service**, in the order of `docs/README.md`'s read-first table: its
   core docs (Service, Business APIs with Candidate screens, Data objects), then its feature docs.
3. **One step per cross-cutting feature doc** that applies (cart, uploads, payments, realtime),
   unless the doc says the feature is unavailable.
4. **Verify** against the running backend (genesis-run-and-test): real data on every screen,
   every action calls its API.

Each subagent's brief is complete: its docs, `project.json`, `design/DESIGN_SYSTEM.md` (Agent
Prompt Guide and Quick Start first), `design/frontend-spec.md`; the app's layout, API client,
routing and theme with files to imitate; the rules (no mocks, a screen without an API is a
reported contract gap; design tokens only; the look, never the brand). Done means the app builds
and type-checks, each screen is listed with its API, and the gaps are listed. Run the steps one
at a time; after each, build, update the progress file and show the user.

## Afterwards

- Deploying the app: genesis-deploy, its Frontend section (`FRONTEND_URL` on every backend).
- A blueprint change: rebuild and re-deliver the frontend service, `git diff` the docs, run a
  step for the screens they touch. A screen that needs a missing API is a blueprint change
  (openappl-blueprint-authoring), never a frontend workaround (CR10).

## Done when

Every step of the progress file is done or blocked with its gap, and the app builds against the
real backend.
