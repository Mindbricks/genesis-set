# The Genesis Compiler API, section 3: Setup

One section page of `compiler-api.md`. The card [`../compiler-api.md`](../compiler-api.md) holds
the call order and one line per rule (ids `GCA3.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

## 3. Setup

1. `genesis install` registers the MCP server `genesis` for Claude Code and Codex. Restart
   the agent afterwards so it loads the tools.
2. The API key.
   - **Getting it:** the user creates it on the Genesis portal's API keys page,
     `https://portal.genesiscompiler.com/keys` (for the stage API `sapi.genesiscompiler.com`,
     `https://stage.genesiscompiler.com/keys`). It is shown once. Give the user that link.
   - **Setting it:** the environment variable `GENESIS_API_KEY`, or `genesis config set-key`
     run by the user in their own terminal. That command reads the key from stdin and stores it
     in `~/.genesis-set/config.json`, readable only by the user. `genesis install` offers the
     same prompt at its end when it runs on a terminal.
   - **Easiest with an agent:** `genesis_requestKey` with `name: "genesis-api-key"` answers the
     local key page link; the user pastes the key there, and the genesis_* tools use it at once.
   - **Never** ask the user to paste the key into the chat, a project file or the blueprint, and
     never print it.
   - **Use the API key for builds**, not a sign-in token: Genesis checks the account's plan before
     a build and before each further service of it, and a sign-in token can expire in the middle
     (`GENESIS_AUTH_EXPIRED`). An API key does not expire.
   - A call without a key answers `GENESIS_API_KEY_MISSING`. Its message names the portal page
     and how to set the key: pass it on as it is.
3. The API base is `https://api.genesiscompiler.com`. Change it only when the user names
   another one (`GENESIS_API_BASE`, or `genesis config set-base <url>`).
4. `genesis doctor` says where the key comes from and which key it is (type prefix and last four
   characters, never the whole key), the API base and
   whether each agent has the MCP server.
