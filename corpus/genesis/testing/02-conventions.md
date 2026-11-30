# Testing the generated services, section 2: Conventions

One section page of `testing.md`. The card [`../testing.md`](../testing.md) holds the checklist
as steps and one line per rule (ids `GTS2.<k>` for this page); this page holds the full text.
Read it when a step or a rule of the card sends you here, once per run. "Section N" in the text
names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page next
to the card.

## 2. Conventions that make the gate computable

- **Case key = `(service, apiName)`**, with `apiName` copied verbatim from the blueprint (and the
  service spec's Business APIs section). One case per API is the minimum; extra cases are fine
  and count as "extra".
- **The population** is every designer-authored API of every service, including APIs authored on
  `auth`. A framework built-in of a system service (auth's `login`, `register`, `currentUser`,
  `mintSessionForUser`, the api-key and machine-session routes, the notification, agent-hub and
  bff surfaces) counts only when the test plan lists that flow; a listed built-in the product
  does not use gets a `BUILT-IN-UNUSED` skip (section 8). An unlisted built-in is out of scope,
  never MISSING.
- **Copy routes, never compose them.** The method and path of a case come from the route list the
  generated service ships, not from the API name or a guess:
  - `_api.json` at the root of the service repo: one JSON file listing every HTTP, socket and SSE
    endpoint (`operationId`, `method`, `path`, auth, path/query parameters, request and response
    shapes, the tenant header where the API reads the session tenant). Read it without booting the
    service.
  - `GET /openapi.json` (and `/swagger` for a browser) on the running service: the same surface
    as OpenAPI 3.
  Framework auth routes have their own shapes (`/login`, `/register`, ...); custom business APIs
  mount under `/v1/`. `serviceBase(service)` in `config.mjs` is the only place that knows how a
  service is addressed on your stack (local ports, a gateway, or the container URLs your deployer
  set).
- **Send a `User-Agent` header on every request.** Many front doors refuse the default
  `curl` / `python` / `node` agents (Cloudflare error 1010); without one the suite fails before
  the first assertion and looks like an outage.
- **Anchor dates to the real today** (`procedures/pitfalls.md`). Put a random per-process suffix in
  every id, SKU, slug and email so re-runs never hit a unique index.
- **Accept the 200 family** where the API answers 201 (register, login, most creates):
  `expectStatus(res, [200, 201])`. The session and list envelopes are in `procedures/pitfalls.md`.
- **No secret in a tracked file.** `brief()` truncates bodies and never prints headers. No token,
  password or provider key is logged, reported or committed. Fake tokens in negative auth cases
  are fine.
