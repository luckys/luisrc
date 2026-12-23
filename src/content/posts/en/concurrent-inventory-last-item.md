---
id: VDE-05
title: "Two customers buy the last item and stock never goes negative"
published: 2026-12-23T12:05:00Z
locale: en
translationKey: vde-05
slug: concurrent-inventory-last-item
draft: true
status: draft
description: "Reproduce an oversale step by step, explore six schedules, and test the reservation against PostgreSQL and SQLite."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: Designing Software We Can Verify"
tags: [vde, software-engineering, concurrency, sqlite, databases]
---

There’s one copy of a book left. Ana and Bruno reserve it almost simultaneously and both receive confirmation. Open the inventory table and you’ll see zero. The constraint preventing negative stock is still active. Neither transaction reported an error.

Where would you look for the missing book?

The information we need is spread across two places. Inventory tells us how many books we can offer from now on. Reservations tell us how many we’ve promised to deliver. Each row on its own can look perfectly reasonable.

In this **VDE** experiment we’ll reconstruct the oversale on paper, explore every schedule in a small model, and see what happens when two real PostgreSQL sessions compete for a row. We’ll also look at how the design changes with SQLite.

## What happened between one and zero?

Imagine the application queries available units. If enough remain, we calculate the new balance in memory, write it, and record a reservation. Ana and Bruno want one unit each.

<a href="/assets/visuals/vde/en/concurrent-inventory-last-item.svg"><img src="/assets/visuals/vde/en/concurrent-inventory-last-item.svg" width="880" height="510" loading="lazy" alt="Ana and Bruno each read one. Bruno writes zero and confirms a reservation. Ana also writes zero and confirms another." style="max-width:100%;height:auto" /></a>

The first subtraction is correct. The second is correct for the value Ana originally read. What’s no longer valid is using that value to make a decision now. Writing the same zero again hides the effect we should have seen in the balance. This is a form of **lost update**.

In a store with no replenishments, deliveries, or cancellations during the test, available and reserved units should still add up to the initial quantity. Here we get `0 + 2 = 2` after starting with one.

Even that condition leaves a gap. Rejecting both customers gives us `1 + 0 = 1`. For this scenario we’ve agreed that if both operations complete normally, one buyer must get the book and the other must receive an out-of-stock response. Either buyer can win.

## Six ways to order two purchases

Reduce each operation to two steps. The first occurrence of a letter represents a read. The second represents an attempt to confirm the reservation. We combine the stock write and reservation record in one step. That leaves failures between them for our database tests.

There are four slots. Choose two for Ana and the others belong to Bruno. Six arrangements preserve each buyer’s internal order. Before stepping through the simulation, predict which schedules let the second reader see zero.

<iframe src="/assets/interactive/vde/index.html?lab=5&amp;lang=en" title="Step through two purchases" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

The [examples repository](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) includes the [files and tests for this article](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/en/vde-05/README.md). Run the commands from `packages/verification-driven-engineering/`.

Use Python 3 to explore all combinations.

```bash
python3 -B schedules.py
```

<div class="overflow-x-auto" role="region" aria-label="Table 1 · Step through two purchases" tabindex="0">

| Schedule | Use the initial read | Decide and debit in one step |
|---|---|---|
| AABB | One reservation | One reservation |
| ABAB | Two reservations | One reservation |
| ABBA | Two reservations | One reservation |
| BAAB | Two reservations | One reservation |
| BABA | Two reservations | One reservation |
| BBAA | One reservation | One reservation |

</div>

In `schedules.py`, `reads` stores what each customer saw. The line that changes the result is `observed = available if recheck else reads[client]`. When we use the current balance, both the decision and the write happen before the model allows the other buyer to advance.

That last detail matters. Adding another query just before a write in a real program still allows another process to intervene. We need an operation that preserves the relationship between checking and debiting.

Four of six schedules oversell in the faulty variant. That doesn’t imply that two out of three concurrent purchases in production will fail. We haven’t measured how often each order occurs or represented every operation on the server.

## What PostgreSQL does when a writer is waiting

The next experiment uses PostgreSQL 18.4 at `READ COMMITTED` isolation. You’ll need Docker running and Python 3. The script starts a temporary container without publishing ports or mounting host directories. You’ll need the image before the first run.

```bash
docker pull postgres:18.4
python3 -B postgres.py
```

In `postgres.py` two `psql` sessions read one unit each. The first updates the row inside an open transaction. The second sends its update. Before allowing the first to commit, the program polls `pg_stat_activity` until it sees the second session waiting for a lock. If the wait never becomes visible within the allotted time, the experiment stops.

Why bother instead of waiting half a second? On a fast machine the second session might already be waiting. On another it might still be starting. A delay assumes the order we want to study. The activity view lets us observe it under controlled conditions.

Here’s the query generated for Ana in the guarded version, reformatted for readability.

```sql
WITH taken AS (
    UPDATE stock
    SET units = units - 1
    WHERE id = 1 AND units >= 1
    RETURNING id
)
INSERT INTO reservations SELECT 'A' FROM taken;
```

`RETURNING` produces a row for each updated row. The insert consumes that result. When the debit can’t find an eligible row, it creates no reservation. This ties together two effects that could otherwise diverge.

To reproduce the bug we replace the update with `SET units = 0 WHERE id = 1`. Zero represents the result computed from the initial read. When the lock is released, a row with that ID still exists. The second buyer writes zero again and gets a row for a reservation.

In the conditional version, PostgreSQL [re-evaluates the condition on the updated row](https://www.postgresql.org/docs/18/transaction-iso.html#XACT-READ-COMMITTED) after the first writer commits. The row now contains zero units and fails `units >= 1`. Here’s what I observed.

<div class="overflow-x-auto" role="region" aria-label="Table 2 · Step through two purchases" tabindex="0">

| PostgreSQL 18.4 write | Available | Reservations |
|---|---|---|
| Store the previously calculated zero | 0 | 2 |
| Subtract if a unit remains | 0 | 1 |

</div>

Both versions use transactions. The lock orders the writes. In the first version, by the time the second statement executes, it has lost the information needed to reject the order.

## What if someone repeats a reservation?

Suppose both requests belong to Ana. The store confirmed her reservation, but the reply got lost and her browser tried again. Should it tell her there’s no book left?

The SQLite example uses a stable key for each intention. Every new request receives a decision. Repeating it with the same quantity retrieves the earlier decision. Reusing the key for another quantity produces a conflict. We remember rejections too. Trying again after a restock requires starting a new operation.

```bash
python3 -B inventory.py
```

In `inventory.py`, [`BEGIN IMMEDIATE`](https://www.sqlite.org/lang_transaction.html) starts a write transaction before looking up the key. SQLite allows one writer at a time. If it can’t acquire access within the configured timeout, the application may receive a contention error. Treating that as a stock shortage would mislead the customer.

The seven tests use temporary databases. In one, two independent connections try to reserve using the same key. We expect two successful replies and a single recorded decision. Another uses a [SQLite trigger](https://www.sqlite.org/lang_createtrigger.html) to cause an error just before recording the outcome. The application rolls back. The test checks the balance and retries.

The two-connection test uses a barrier to ensure both workers are ready before competing. We still don’t control every scheduling decision. That’s one reason to keep the six-schedule model too.

## Which design would I choose for the store?

For purchases affecting one row, a conditional update keeps the rule close to the data that makes it true. Reserving several products may require locking multiple rows. We’ll need to decide in which order to acquire the locks and how to recover from conflicts. Another option is serializable isolation with retries for aborted transactions. Cost depends on contention and how much work must be repeated.

The PostgreSQL example covers two different buyers. Before using it with retries, I’d also port the request identity, decision log, and recovery tests from SQLite. A passing result in one engine leaves the other adapter to be tested.

Try starting with three units and having each customer request two. Decide what quantity to record for each reservation and change the check that currently counts rows. The correct result leaves one available and two committed. If your check still treats one reservation as one book, you’ve found a defect in the model itself.

So far we could query inventory and reservations in the same database. How would we do the accounting if payment confirmation lived on another company’s servers?

---

**Testing VDE · 05 of 10**

Previous · [Which actions should a user interface offer? An OpenNebula example](/en/posts/testing-ui-actions-opennebula)

Next · [The customer has paid, but our application still doesn’t know](/en/posts/payments-retries-lost-response)
