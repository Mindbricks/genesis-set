# Running and debugging the generated services locally, section 3: Ports and signing keys

One section page of `run-locally.md`. The card [`../run-locally.md`](../run-locally.md) holds
the start sequence and one line per rule (ids `GRL3.<k>` for this page); this page holds the
full text. Read it when a step or a rule of the card sends you here, once per run. "Section N"
in the text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis
page next to the card.

## 3. Ports and signing keys

Dev ports (every `.dev.env` sibling URL is built from them):

| Service | Port |
|---|---|
| `auth` | 3001 |
| `bff` | 3002 |
| `notification` | 3003 |
| `document` | 3004 |
| `agenthub` | 3006 |
| `mcpbff` | 3600 |
| business services | 3050, 3051, ... in blueprint order |

Check the real value in the service's `.dev.env` (`HTTP_PORT`) before you rely on the table.

Signing keys: each service signs its tokens with its own Ed25519 key, in `SERVICE_PRIVATE_KEY_PEM`
and `SERVICE_KID` (in compose: `<SVC>_SERVICE_PRIVATE_KEY_PEM` and `<SVC>_SERVICE_KID`).
Without one the service starts degraded and the login service cannot issue sessions.

```sh
openssl genpkey -algorithm ed25519 -out key.pem    # PKCS#8 PEM
uuidgen                                             # any UUID works as the key id
```

Put the PEM in double quotes when it goes into a `.env`. Keys are yours; the compiler never
holds them.

Peer tokens need nothing more. `PROJECT_ID` is set in every slot file (the blueprint's id, or
its codename), and each nodejs service publishes its own public key at
`/.well-known/jwks/services/<PROJECT_ID>/<service>`; a service checks a peer's token against the
copy it reads from the peer's own address (`SERVICE_<NAME>_URL`, `AUTH_SERVICE_URL` for the login
service). A peer token refused with `SERVICE_<NAME>_URL is unset or not absolute` names the
address to set; `SERVICE_<NAME>_PUBLIC_KEY_PEM` (the peer's public key, `openssl pkey -in key.pem
-pubout`) pins the key instead of fetching it. The test transport's machine-token mint reads the
peer's build language from the same document (`mbLanguage`) at the same address before it mints
for that peer, so a stand-in key host must serve `{ "keys": [...], "mbLanguage": "<language>" }`;
a pinned peer, or one that answers without the member, is refused with
`422 TEST_TRANSPORT_TARGET_UNVERIFIED` (see [testing.md](../testing.md)).
