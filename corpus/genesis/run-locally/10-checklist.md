# Running and debugging the generated services locally, section 10: Checklist

One section page of `run-locally.md`. The card [`../run-locally.md`](../run-locally.md) holds
the start sequence and one line per rule (ids `GRL10.<k>` for this page); this page holds the
full text. Read it when a step or a rule of the card sends you here, once per run. "Section N"
in the text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis
page next to the card.

## 10. Checklist

- [ ] Checkouts at the commit of the build being debugged; container runtime (`docker info`), RAM and ports checked, or the no-runtime way of 4c chosen with the user.
- [ ] `.env` filled: passwords and one Ed25519 key and key id per service.
- [ ] Every service `boot.state: ready` and `readiness.ready: true`, not just 200 OK.
- [ ] Failure reproduced with the same symptom, or reported as not reproduced.
- [ ] Owner decided: blueprint, custom code, compiler, deployment; fix routed there.
- [ ] Stack stopped, or the running state reported.
