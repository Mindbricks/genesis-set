# Running and debugging the generated services locally, section 5: Resource checklist

One section page of `run-locally.md`. The card [`../run-locally.md`](../run-locally.md) holds
the start sequence and one line per rule (ids `GRL5.<k>` for this page); this page holds the
full text. Read it when a step or a rule of the card sends you here, once per run. "Section N"
in the text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis
page next to the card.

## 5. Resource checklist (before `up`)

- RAM: the infrastructure alone takes about 3 GB (Elasticsearch heap is set to 512 MB); each node
  service needs 200-400 MB more. Give Docker 6 GB or more and run only the services the
  reproduction needs.
- Ports: each service publishes its own dev port; free them first (`lsof -i :<port>`). Two stacks
  of different projects on one machine collide on the same dev ports: run one at a time or change
  the published port in the compose file you own.
- One heavy job at a time on one machine: not a full stack, a test run and a build together.
- Report what is left running when you stop.
