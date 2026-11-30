# Extending the generated code: custom code, section 7: Guarded writes from a lifecycle hook

One section page of `custom-code.md`. The card [`../custom-code.md`](../custom-code.md) holds
the central rules and one line per rule (ids `GCC7.<k>` for this page); this page holds the full
text. Read it when a step or a rule of the card sends you here, once per run. "Section N" in the
text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis page
next to the card.

## Guarded writes from a lifecycle hook

A lifecycle hook runs after its transition, and two facts of one source can be
in flight at once: a settlement voids the original invoice and issues a fee
invoice, and the original's `afterInvoiceFinalized` arrives last. The runtime
skips a trigger whose state the invoice has left (`InvoiceLifecycleEventStale`:
an `afterInvoiceFinalized` of an invoice voided since runs no hook), and a late
provider event that did not move the invoice fires nothing. A hook that writes
one record's id onto ANOTHER row still compares before it writes, so a slow
hook of an older invoice never replaces a newer one: keep the order key next to
the reference (`invoice.issuedAt` for an invoice; `firedAt`, the instant the
hook runs, is in scope too) and write only when the stored one is missing or
not newer.

```js
// afterInvoiceFinalized: point the charge at THIS invoice, unless a newer one
// already took its place (a settlement that voided this one and issued another).
// API.getCharge / API.setChargeInvoice stand for the design's own business APIs.
const charge = await API.getCharge({ chargeId: invoice.metadata?.sourceObjectId })
if (!charge.invoiceIssuedAt || charge.invoiceIssuedAt <= invoice.issuedAt) {
  await API.setChargeInvoice({
    chargeId: invoice.metadata?.sourceObjectId,
    invoiceId: invoice.providerInvoiceId,
    invoiceIssuedAt: invoice.issuedAt,
  })
}
```

The same rule holds for a payment hook that stamps a ticket or a charge: carry
the key the event names and compare it with the stored one in the write.
