# Genesis additions: How-to: the payment flow

These notes add to the mind-set procedure `procedures/howto-payment-flow.md` (installed at
`~/.mind-set/current/procedures/howto-payment-flow.md`). Follow that procedure; at each place below,
do what this file says. They hold what is true of the Genesis compiler and the code it
generates, and the Genesis Compiler API steps.

## 1. In "The steps"

Instead of the mind-set step that starts "6. **Validate** (§9), and report.":

6. **Validate, then climb the ladder on the running service** (§9), and report.

## 2. In "Rules (id and one line; the page holds the full text) > 9. Validate, verify, report: [`09-validate-verify-report.md`](howto-payment-flow/09-validate-verify-report.md)"

Add:

- **HP9.2 Runtime prerequisites**: auth compiled AFTER the provider; buyer, operator, staff sessions.
- **HP9.3 Webhook secret step**: once after the first compile and every reset.
- **HP9.4 Payment re-provision after a database reset**: plans first, then webhooks.
- **HP9.5 READ THE `transport` FIELD**: only `transport: "absent"` is a skip.
- **HP9.6 Rung fails**: a 500 on your route is a design fault.
