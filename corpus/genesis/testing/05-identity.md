# Testing the generated services, section 5: Identity bootstrap

One section page of `testing.md`. The card [`../testing.md`](../testing.md) holds the checklist
as steps and one line per rule (ids `GTS5.<k>` for this page); this page holds the full text.
Read it when a step or a rule of the card sends you here, once per run. "Section N" in the text
names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page next
to the card.

## 5. Identity bootstrap (`session.mjs`)

Three actors, all through the PUBLIC auth surface:

- **customer.** `POST /register` (the user shape from the auth spec: custom user properties are
  required when the blueprint says so). On `emailVerificationNeeded`, run the two-call verify chain
  (`POST /api/auth/verify/email-verification/start`, then `complete` with `secretCode` as a
  STRING; `procedures/pitfalls.md`). On the dev slot the start call echoes `secretCode`; on stage
  and prod it never does (a real mailbox, or a sink you read yourself). Then `POST /login`.
  Register and login answer 201 with the flat session envelope: `accessToken` at the top level,
  `userId` beside it. Read the token from the body first, `set-cookie` only as a fallback.
- **staff** (any custom role). A customer, then the super-admin grants the role with
  `PATCH /userrole/:userId { roleId: "<role>" }`, then a FRESH login: a session minted before the
  grant does not carry it. Under `usersHaveMultipleRoles` the stored `roleId` is an array: send and
  assert the array form. A role-gated API answers 403 to the wrong actor; that 403 is a valid
  assertion, not a reason to add the role to `absoluteRoles`.
- **super-admin.** The blueprint's bootstrap credential
  (`authentication` -> `loginDefinition.userSettings.superAdminIdentifier` / `superAdminPassword`),
  inserted once when absent. In a Genesis project that value should be an `$ENV:` reference
  (`compiler-api.md`), the identifier as well as the password. The generated nodejs env files
  carry both references as they are (`SUPER_ADMIN_IDENTIFIER=$ENV:NAME`) and the service reads
  NAME at boot; an identifier variable left unset seeds the default `admin@admin.com`
  (`+10000000000` when mobile is primary), so log in with that, or set the variable before the
  first boot (the row is seeded once). The suite resolves it at runtime from environment
  variables you name (the same variables the blueprint references) and nowhere else: not a
  literal in `config.mjs`, not a line in a report, not a committed file. Never print it, `cat`
  it or paste it into a prompt.

Sessions are memoised per process, and a bootstrap failure degrades instead of aborting:
`superAdmin()` that cannot log in throws `SkipError('BLOCKED-IDENTITY: ...')`, `staff()` inherits
it, and every case that needs either actor records a reasoned skip. A blocked identity is a
FINDING to report with the exact 403 body, never a reason to reset a password in the database.

`registerUser(tag, extra)` is the one-call composite (register, verify if needed, login)
every fixture uses for a throwaway actor. Give it a `tag` so the data is traceable to the case.
