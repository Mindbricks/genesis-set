# Running and debugging the generated services locally, section 1: What you have

One section page of `run-locally.md`. The card [`../run-locally.md`](../run-locally.md) holds
the start sequence and one line per rule (ids `GRL1.<k>` for this page); this page holds the
full text. Read it when a step or a rule of the card sends you here, once per run. "Section N"
in the text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis
page next to the card.

## 1. What you have

- One git repo per service, `<codename>-<service>-service`, in your own account. Check them out
  side by side in one parent folder; the compose stack of section 4 expects that layout.
- The repo is the compiler's output plus your own files. You never edit generated files: the next
  build overwrites them. Extension goes through custom code, see [custom-code.md](../custom-code.md).
- Env files (nodejs): `.dev.env`, `.test.env`, `.stage.env`, `.prod.env` are committed with secret
  keys left blank; `.<slot>.secrets.env` is your gitignored keystore. There is no `.exp.*` file.
- `Dockerfile.dev` builds the local image; `Dockerfile.prod` is the production image. An image
  runs as the unprivileged `node` user (uid 1000) and never contains a `.<slot>.secrets.env`:
  the generated `.dockerignore` keeps it out of the build. A container gets its secrets at run
  time, as environment variables or as a read-only keystore file named by `MB_SECRETS_FILE`.
- Treat the checkout as a build artifact: after any new build of that service, pull it before you
  debug. A checkout at an older commit cannot reproduce a failure of a newer one.
