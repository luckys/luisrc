---
id: VDE-01
title: "Introducing Verification-Driven Engineering: What Convinces Us That a Change Works?"
published: 2026-12-23T12:01:00Z
locale: en
translationKey: vde-01
slug: all-tests-pass-inventory-wrong
draft: false
status: published
description: "VDE is an experiment in deciding what to check before accepting a change. We start with an inventory bug that slips past six tests."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: Designing Software We Can Verify"
tags: [vde, software-engineering, testing, mutation-testing, sqlite, software-quality]
---

Sometimes I get to the end of a code review and hesitate over the Approve button. I understand the change and the tests pass. What I struggle to explain is what kind of mistake could have slipped past every one of those tests.

That hesitation is what led me to start this series on **Verification-Driven Engineering (VDE)**. It’s a working name for an experiment. I want to find out how we design software when we start by describing a plausible mistake and figuring out how we’d spot it, before we write the solution.

Over ten articles, we’ll try that idea in a few different settings. How can we tell whether a screen shows the latest data when responses arrive out of order? What would we have to observe to know whether a retry charged a customer twice? At the end of the series, we’ll return to a question I’m still working through. When is the extra time we spend verifying a change worth it?

To start, I wanted to put my own judgment to the test. I wrote six tests for an inventory reservation. They covered cases like two customers competing for the last item, a lost reply and a database failure. Then I deliberately introduced a bug to see which of the six would catch it.

All six passed. Let’s see what I missed.

## What we expect from a reservation

Imagine a store that sells notebooks. When someone reserves two, we take them out of available stock and record the reservation. If the browser loses the reply, the customer can repeat the request. The store should remember its original decision.

We’ll use one store, one product for sale, and a key identifying each reservation attempt. There’s a second product we must leave alone. Nobody replenishes stock, cancels orders, or ships parcels during the experiment.

That gives us a simple check at the end of each test. The units available plus those in accepted reservations should add up to the initial quantity. We call a relationship that should hold as we move between valid states an **invariant**.

Start with three notebooks and reserve two. We expect one on the shelf and two in the reservation ledger. If the code returns `reserved` while two remain on the shelf, we’ve invented a notebook. Reading the response alone won’t tell us that.

## A bug in a single argument

In `inventory.py` an operation tries to remove the requested quantity. Here’s the relevant part.

```python
changed = db.execute(
    "UPDATE stock SET units = units - ? WHERE sku = 1 AND units >= ?",
    (quantity, quantity),
).rowcount
```

The first placeholder tells us how much to subtract. The second tells us how much must be available **before** the subtraction for the order to qualify. For a request for two, both arguments equal two, although they serve different purposes.

If the update changes the row, we record an accepted reservation. Otherwise we record insufficient stock. We assume the product exists and the quantity has been validated. A catalog that allows products to disappear would need a policy for that case.

Now imagine changing the arguments to `(1, quantity)`. The store still rejects orders that exceed available stock. It still subtracts the right amount when two customers compete for the last item. The fault shows up when we accept a reservation for several units.

<a href="/assets/visuals/vde/en/all-tests-pass-inventory-wrong.svg"><img src="/assets/visuals/vde/en/all-tests-pass-inventory-wrong.svg" width="880" height="510" loading="lazy" alt="With three in stock, both programs leave two after a request for one. Request two and the original leaves one while the faulty version leaves two." style="max-width:100%;height:auto" /></a>

Try ordering all three notebooks. Then ask for four. Notice when a larger input stops being useful for catching this particular bug.

<iframe src="/assets/interactive/vde/index.html?lab=1&amp;lang=en" title="Which order exposes the bug?" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

## Why all six tests agreed

Before adding a test, look at which inputs actually reach the subtraction.

<div class="overflow-x-auto" role="region" aria-label="Table 1 · Which order exposes the bug?" tabindex="0">

| Scenario | What the test checks | Successful debit |
|---|---|---|
| Two different customers | Only one gets the last unit | One |
| Same concurrent request | A single decision is recorded | One |
| Lost reply | Remember success and reject a changed quantity | One |
| Rejected request | Remember the rejection | None |
| Invalid inputs | Reject without writing | None |
| Failure recording a reservation | Roll back and allow a retry | One on retry |

</div>

Some tests did ask for two notebooks. That could lead us to rule out quantity as the explanation. But in those tests the customer either wanted more than was available or was trying to change a previous reservation. None successfully debited two.

Repeating the race for the last unit a thousand times might reveal another concurrency problem. In every one of those runs the correct and incorrect arguments would still both equal one.

**Code coverage** helps locate instructions that never execute. This instruction runs. We can even observe both an update that affects one row and one that affects none. To distinguish these programs we need the subtraction operands to differ and someone to check the outcome.

## How do we know which answer to expect?

In testing, an **oracle** is a way of deciding whether an observation is correct. It might be a table agreed with the business, another implementation, a mathematical relationship, or a human review. [Barr and colleagues’ survey of the oracle problem](https://web.eecs.umich.edu/~weimerw/2021-481F/readings/testoracles.pdf) explains why generating inputs and judging their outputs are separate problems.

It’s tempting to reuse the function that calculates how much to debit in the test. If it starts returning one every time, the application and its expected result may change together. We save some duplication at the cost of losing a way to catch the defect.

Here I can count the notebooks without consulting the implementation. I added this method to `Inventory` in `inventory.py`.

```python
def test_partial_multi_unit_debit(self):
    self.db.execute("UPDATE stock SET units = 3 WHERE sku = 1")
    self.assertEqual(reserve(self.db, "A", 2), "reserved")
    self.verify_state(1, 1, initial=3)
```

The two ones on the last line mean different things. One unit should remain and there should be one request record. `verify_state` also checks the other product, totals accepted quantities, and verifies conservation.

Why three and two when two and two would work? I wanted some stock left. An implementation that always emptied the shelf would get a sellout right too. Three and two distinguish that variant.

## Reproduce the four runs

The [examples repository](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) includes the [files and tests for this article](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/en/vde-01/README.md). Run the commands from `packages/verification-driven-engineering/`.

You’ll need Python 3 with the standard `sqlite3` module. I used Python 3.12.3 and SQLite 3.45.1. Each test creates a temporary database.

```bash
python3 -B mutation.py
python3 -B inventory.py
```

The first program creates two successive copies of the implementation in a temporary directory. It runs each with and without the new test and checks which assertion fails. The second lists the results of all seven tests on the original.

<div class="overflow-x-auto" role="region" aria-label="Table 2 · Which order exposes the bug?" tabindex="0">

| Program | Original selection | Including a two-unit order |
|---|---|---|
| Subtract the requested quantity | 6 of 6 pass | 7 of 7 pass |
| Always subtract one | 6 of 6 pass | 6 of 7 pass |

</div>

The discrepancy is in the first product’s balance. The variant leaves two where the test expected one. A broken SQLite import would also fail the run but tell us very little about the test’s ability to detect this error.

This is a small example of [mutation testing](https://stryker-mutator.io/docs/). A mutation is a deliberate change to a program. A test detects the mutant when it distinguishes the variant from the original. A survivor deserves investigation. Sometimes the programs are equivalent for all allowed inputs. Sometimes we’ve missed a useful input.

## What I’d change in the next review

I’d start by asking in the pull request which order would catch a store that always subtracts one. Three lines are enough to illustrate it. Automating hundreds of mutations might make sense later, once we know which faults matter and how long the suite takes.

The new test leaves other questions open. Debiting stock and recording the reservation might work on one connection and fail with two writers. Fulfillment could ship an extra parcel. Allow partial reservations and even the expected result may need revisiting.

Try replacing the subtraction in a copy of `inventory.py` with `units = 0`. Keep just `(quantity,)` for the threshold. Predict the failing test and the balance before running it. If you only get a SQL binding error, you haven’t reached the intended defect yet.

We found this gap after building the reservation. What information would have helped us spot it while designing the operation?

---

**Testing VDE · 01 of 10**

Next · [Verification-Driven Engineering: an experiment in deciding what to verify before coding](/en/posts/verification-driven-engineering-experiment)
