---
id: VDE-06
title: "The customer has paid, but our application still doesn’t know"
published: 2026-12-23T12:06:00Z
locale: en
translationKey: vde-06
slug: payments-retries-lost-response
draft: true
status: draft
description: "Simulate lost responses, retries and restarts with three independent records. Find a duplicate charge outside the store."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: Designing Software We Can Verify"
tags: [vde, software-engineering, distributed-systems, idempotency, ecommerce]
---

You’ve just bought a book. After several seconds of “Processing payment,” the store asks you to try again. Before pressing the button you see a bank notification for the purchase amount.

From the browser it looks like a failed operation. From the payment provider’s side it may be complete. If you’re building the checkout, what should that button do?

The answer depends on something often missing from the first purchase diagram. A system can complete an operation and lose its chance to tell the next system about it.

In this **VDE** lab we’ll separate the store, provider, and warehouse data. We can interrupt execution at specific points and check what each participant observes during recovery.

## The trouble starts when we record “failed”

Imagine order P for €25. The store records its intention to charge the customer and identifies the first attempt as `P:1`. The provider records a charge of 2,500 cents. At that moment the connection drops.

<a href="/assets/visuals/vde/en/payments-retries-lost-response.svg"><img src="/assets/visuals/vde/en/payments-retries-lost-response.svg" width="880" height="510" loading="lazy" alt="The provider confirms charge P:1. The store loses the reply and the order stays pending until it checks the provider’s records." style="max-width:100%;height:auto" /></a>

A request that never reached the provider could produce the same timeout. The store can’t tell these histories apart using that local observation. Recording a definitive failure might allow the checkout to start a new attempt with another ID. In one history that would be the first charge. In the other it would be the second.

The order stays pending in our lab. The user should be able to check its status without generating another charge. Before asking for another payment method, we’d need more information, such as a definitive reply about that attempt.

Here the property we want to verify changes the design. To investigate an attempt later we need to identify it even if the process that sent it disappears.

## What an idempotency key identifies

An operation is **idempotent** with respect to an effect if repeating it preserves the result of applying it once. We care about the number of accepted charges for one intention. Network attempts, log entries, and replies may all occur several times.

Consider someone buying the same book twice at the same price. Perhaps they’re buying gifts for two friends. Deduplicating on customer, product, and amount might reject a legitimate purchase. At the other extreme, generating a fresh ID for every HTTP request turns each retry into a distinct operation.

We keep the attempt ID while resolving the same purchase. Our provider model stores the associated amount and rejects reuse of the key with a different amount. When integrating a real provider, check which operations it covers, how it compares parameters, what happens with simultaneous requests, and how long it retains keys. [Stripe’s idempotency documentation](https://docs.stripe.com/api/idempotent_requests) is one example of a contract to review before integrating an API.

A provider key can’t identify everything. An event delivered twice may carry the same event ID. Two different events can refer to the same object. The warehouse also needs to recognize repeated packing instructions for one order. These are three levels of identity. [Stripe’s webhook guide](https://docs.stripe.com/webhooks#handle-duplicate-events) also discusses the distinction between events and objects.

## A lab with three records that can disagree

The [examples repository](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) includes the [files and tests for this article](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/en/vde-06/README.md). Run the commands from `packages/verification-driven-engineering/`.

`payments.py` creates three SQLite files in a temporary directory. One process represents all three participants so we can control failures without connecting to a payment service. Each file commits its own writes.

<div class="overflow-x-auto" role="region" aria-label="Table 1 · Explore retry effects" tabindex="0">

| Participant | What it stores | What we can observe |
|---|---|---|
| Store | Order, amount, and status | Pending, ready, sent, or under review |
| Simulated provider | Accepted attempts and amounts | Number of distinct charges |
| Simulated warehouse | Instructions accepted by order | Number of packing requests recorded |

</div>

We use one order with a single full charge and one packing instruction. The agreed price is in euros. The reservation remains valid until cancellation or expiration. Partial refunds, multiple currencies, split shipments, and authorizations awaiting capture would each change the accounting.

Run the eight scenarios with Python 3.

```bash
python3 -B payments.py
```

The uncertainty originates in `Checkout.charge`.

```python
def charge(self, key="P:1", lose=False):
    write_once(self.bank, key, 2500)
    if lose:
        raise TimeoutError("el proveedor ya confirmó")
```

By the time the exception is raised, `write_once` has closed the provider’s transaction. A rollback in the store can’t undo that write. Move the exception up one line and we would be testing a different failure.

The faulty control sends another charge as `P:2`. The store queries `P:1`, sees the correct amount, and requests packing. The order appears to finish successfully. To discover the second charge we must look in the provider’s ledger. Our store doesn’t yet know how to do that for unknown attempts.

<iframe src="/assets/interactive/vde/index.html?lab=6&amp;lang=en" title="Explore retry effects" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

<div class="overflow-x-auto" role="region" aria-label="Table 2 · Explore retry effects" tabindex="0">

| Scenario | Charges | Packing requests | Local state |
|---|---|---|---|
| New key after a lost response | 2 | 1 | Sent |
| Same key and two notifications | 1 | 1 | Sent |
| Concurrent retry using the same key | 1 | 1 | Sent |
| Notification before charge | 0 | 0 | Pending |
| Restart after requesting packing | 1 | 1 | Sent after recovery |
| Amount mismatch | 1 | 0 | Under review |
| Expired reservation | 1 | 0 | Under review |
| Cancelled order | 1 | 0 | Under review |

</div>

The first test passes precisely when it reproduces two charges. It’s our control for checking that the environment can expose the defect. Reading only the summary of passing tests could lead you to the opposite conclusion.

## What it means to reconcile an order

We treat a notification as a reason to query the independent record again. **Reconciliation** means comparing local knowledge against another source and deciding how to resolve differences.

If the attempt hasn’t appeared yet, we leave the order pending. A recorded charge matching the expected amount lets a pending order become ready. Cancellation, expiration, or an amount mismatch routes it to review. Someone must decide whether to recover the reservation, issue a refund, or investigate.

The transition must check current state at write time. One process can receive a payment response while another cancels the order. The example allows cancellation only while pending. A product that supports later cancellation would need a way to stop packing already underway. That behavior is outside the lab.

## The second response we can lose

When the order is ready, the store sends an instruction to the warehouse, then records that it has sent it. What happens if the process stops in between?

In `test_restart` the warehouse has one packing instruction and the store still shows `ready`. We create another `Checkout` instance pointing to the same files and reconcile again. The warehouse recognizes the order ID and keeps one instruction. The store ends up in `sent`. Here “sent” means we dispatched the packing instruction. Physical delivery is outside the model.

We could mark the order sent before contacting the warehouse. Now an interruption could leave a sent order with no instruction received. Moving the line changes which failure is possible. A persistent queue of pending work can help recover delivery, but we still need to decide how the receiver handles duplicates.

## Frontend lab · What to clear when a response arrives

Use this message form to isolate the user experience from the payment contract. Press Enter twice, edit the text, and confirm the first request. With the fix off, the form sends two requests and the old reply erases your new draft.

<iframe src="/assets/interactive/vde/frontend.html?case=submit&amp;lang=en" title="Double submission, failure, and pending edits" loading="lazy" width="100%" height="625" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

The fix checks for an outstanding request in the `submit` handler and disables the button. It also remembers the edit number of the submitted draft. Each input event increments that number. A successful response clears the field only if the edit number still matches. Comparing strings alone would miss someone deleting a message and typing exactly the same thing again.

Try **Fail request** too. You should be able to retry with Enter while keeping the draft, then see an empty field after confirming without further edits. The test observes the request count, the input value, and accepted effects. This protection lasts as long as this instance of the form. Another tab or a reload still requires a stable key on the server.

Follow the [component handlers](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/verification-driven-engineering/frontend.js) and the [browser assertions](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/verification-driven-engineering/frontend.test.mjs) side by side. With Chromium installed through Playwright, run the exercise from the lab directory.

```bash
node --test --test-name-pattern=submit frontend.test.mjs
```

## What’s missing before we can trust recovery?

We can ask whether any execution produced two packing requests. That’s a **safety** property. We can also ask whether every paid and still valid order will eventually be prepared or routed to review. That’s a **liveness** property.

Someone explicitly calls `reconcile` in the tests. A service needs a mechanism to find pending orders, query the provider again, and flag cases that remain unresolved too long. If that mechanism stops, we can prevent every duplicate and still leave every customer waiting.

We inject exceptions and reconstruct objects from persistent data. Real process crashes, provider delays, notification transport, and retention periods still need investigation. The `write_once` contract is a simulator design choice.

Try removing the second reconciliation after restart. Write a check that fails because the order is still ready and another that passes because packing was requested only once. The difference suggests what to monitor alongside duplicate counts in production.

---

**Testing VDE · 06 of 10**

Previous · [Two customers buy the last item and stock never goes negative](/en/posts/concurrent-inventory-last-item)

Next · [What can we prove about our inventory with Z3?](/en/posts/formal-verification-inventory-z3)
