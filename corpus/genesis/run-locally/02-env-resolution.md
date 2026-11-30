# Running and debugging the generated services locally, section 2: Env resolution

One section page of `run-locally.md`. The card [`../run-locally.md`](../run-locally.md) holds
the start sequence and one line per rule (ids `GRL2.<k>` for this page); this page holds the
full text. Read it when a step or a rule of the card sends you here, once per run. "Section N"
in the text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis
page next to the card.

## 2. Env resolution (why a value is not what the file says)

Order, strongest first:

```
non-empty variable in the process environment (shell, compose, orchestrator)
  > the keystore: the file MB_SECRETS_FILE names, else .<slot>.secrets.env (your local keystore)
  > .<slot>.env               (committed slot file)
```

- `SERVICE_CONFIG` selects the slot file at boot; the default is `test`. The nodejs scripts set it:
  `npm run dev` (ts-node) and `npm run start-dev` (built `dist/`) run the `dev` slot,
  `start-stage` / `start-prod` the others; plain `npm start` runs `test`.
- The env files load through dotenv, which does not override a variable that is already set. That
  is why one tree runs natively (file values) and in compose (container values) unchanged.
- A variable the process holds EMPTY is not filled from the slot file, but the keystore still
  fills it. A secret you put in the keystore therefore does not win over a non-empty injected one.
- If a key looks ignored, print what the process really holds before editing files: the shell
  value or the compose `environment:` entry is usually the one that won.
- Slots `test`, `stage` and `prod` carry EMPTY peer addresses (`SERVICE_URL`, `AUTH_SERVICE_URL`,
  `SERVICE_<NAME>_URL`, `SERVICE_MCPBFF_URL`); the deployer fills them. `dev` keeps local ones.
  The JWT public key URL is `AUTH_SERVICE_URL` + `/publickey`.
- Never copy a secrets file into a commit, an issue, a log or a bug report.
