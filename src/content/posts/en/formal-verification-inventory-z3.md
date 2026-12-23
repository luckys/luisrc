---
id: VDE-07
title: "What can we prove about our inventory with Z3?"
published: 2026-12-23T12:07:00Z
locale: en
translationKey: vde-07
slug: formal-verification-inventory-z3
draft: true
status: draft
description: "Six Z3 queries explore counterexamples and show how a true property can conceal an arithmetic error."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: Designing Software We Can Verify"
tags: [vde, software-engineering, z3, formal-verification, mathematics]
---

I show you a function that subtracts reserved units from inventory. Then I show you a mathematical proof that adding what’s left to what we reserved gives exactly the starting quantity. Would you approve the change?

Before deciding, try the operation with an unsigned eight-bit integer and modular arithmetic. We have zero units and someone reserves one. Subtraction leaves 255. Add the reserved unit and we get zero again.

The identity holds and we’ve just promised a product that doesn’t exist.

One question in my **Verification-Driven Engineering** experiment is when it’s worth bringing formal methods into a discussion. We’ll use [Z3](https://github.com/Z3Prover/z3) to answer one question, build a proof that works for our model, and locate the point where it stops helping us decide whether to accept the program.

## What we want to prove about an operation

Return to the [store with one item left](/en/posts/concurrent-inventory-last-item). Set aside the two database connections for a moment. We’ll study the effect of a new, accepted reservation executed as one indivisible step.

<div class="overflow-x-auto" role="region" aria-label="Table 1 · Compare modular and widened sums" tabindex="0">

| Symbol | Meaning |
|---|---|
| `n` | Initial quantity |
| `s` | Units available now |
| `h` | Units committed to reservations |
| `q` | Quantity requested |
| `s'` and `h'` | Quantities after the operation |

</div>

Start with mathematical integers. For a valid initial state, available and committed quantities must be nonnegative and add up to the initial total. We can group these three statements under one name.

```text
I(s, h, n) = (s ≥ 0) ∧ (h ≥ 0) ∧ (s + h = n)
```

The symbol `∧` means all the conditions must hold together. We accept a positive quantity that fits within available stock. On success, the new state is given by `s' = s − q` and `h' = h + q`.

With five available units, two reserved, and a request for three, we move from `(5, 2)` to `(2, 5)`. The sum is still seven. To generalize, substitute both expressions into the sum.

```text
s' + h' = (s − q) + (h + q)
        = s + h
        = n
```

The two occurrences of the requested quantity cancel. Where did we use the fact that the order fits in stock? Nowhere so far. We need it to establish `s − q ≥ 0`. And `h + q` stays nonnegative because we add a positive quantity.

We’ve separated two easily confused properties. Moving units between accounts preserves the total even if one goes negative. A store that doesn’t accept backorders needs both conditions.

## Turning the proof into a search

In the concurrency lab we could enumerate six schedules. Here the variables represent integers with no fixed upper bound. A loop checking every quantity up to a million leaves the next number open.

Let’s reverse the question. Is there a valid initial state and an allowed quantity that produce an invalid final state?

```text
I(s, h, n) ∧ q > 0 ∧ q ≤ s ∧ ¬I(s', h', n)
```

The symbol `¬` negates what follows it. Values that make the entire expression true give us a counterexample. Establishing that such a combination is impossible tells us that the transition preserves the property for every input covered by those assumptions.

A **satisfiability** problem asks whether some assignment of values makes a formula true. SAT works with Boolean variables. SMT, or satisfiability modulo theories, also lets us express relationships with defined meanings in theories such as integer arithmetic and bit vectors.

Z3 takes the constraints in the formula. It can combine a search through logical alternatives with specialized procedures that check arithmetic compatibility. Exploring `s' < 0`, for example, would require both `q > s` and `q ≤ s`. Ruling out that contradiction eliminates an entire family of possible values. [Programming Z3](https://theory.stanford.edu/~nikolaj/programmingz3.html) explores the internal mechanisms with more examples.

## Interpreting a result in light of its question

The [examples repository](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) includes the [files and tests for this article](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/en/vde-07/README.md). Run the commands from `packages/verification-driven-engineering/`.

This lab uses C++17 and the Z3 API. On Debian or Ubuntu you’ll need a compiler such as `g++` and the Z3 development headers and library, available in `libz3-dev`. Compile and run the six queries with these commands.

```bash
g++ -std=c++17 -Wall -Wextra -pedantic stock.cpp -lz3 -o stock
./stock
```

In `stock.cpp` these expressions build the model. `ctx` is the Z3 context defined at the start of `main`.

```cpp
const auto stock = ctx.int_const("s");
const auto qty = ctx.int_const("q");
const auto held = ctx.int_const("h");
const auto initial = ctx.int_const("n");
const auto invariant = stock >= 0 && held >= 0 && stock + held == initial;
const auto accepted = invariant && qty > 0 && qty <= stock;
const auto left = stock - qty;
const auto next = held + qty;
```

Here `stock` represents a symbol in the formula. Subtraction builds an expression that Z3 can analyze. We haven’t chosen how many books we have.

The `check` function creates a solver per query, sets a five-second timeout, and compares the answer to the expected one. `sat` means the formula is satisfiable. `unsat` means it’s unsatisfiable. If the tool returns `unknown`, the question remains open and the program reports that we lack an answer.

<div class="overflow-x-auto" role="region" aria-label="Table 2 · Compare modular and widened sums" tabindex="0">

| Question about integers | Observed with Z3 4.8.12 | What we learned |
|---|---|---|
| Can a valid order use all stock? | `sat` | The boundary is reachable |
| Can an accepted reservation break the invariant? | `unsat` | The step preserves the property |
| Can a double debit break the sum? | `sat` | The property detects this fault |

</div>

The first query guards against a curious failure. Add `q > s` to the acceptance conditions while keeping `q ≤ s`. Looking for a violation once again gives `unsat` because we can never accept an order. We’ve proved something about an impossible path. This is **vacuity**. Checking that at least one relevant situation is reachable helps expose it.

The third query is another control. Debit twice but reserve once and the sum won’t balance for one available unit and one requested. To print a witness, add `if (result == z3::sat) std::cout << solver.get_model();` immediately after `solver.check()`. Z3 may choose different values.

## An identity that holds in eight bits

Return to the zero we started with. Eight bits distinguish 256 patterns. Interpreted as unsigned quantities, they represent zero through 255. In fixed-width [bit-vector arithmetic](https://microsoft.github.io/z3guide/docs/theories/Bitvectors/), an operation retains the low bits of its result. Subtracting one from zero sets all eight bits to one. Adding one produces a carry that no longer fits.

<a href="/assets/visuals/vde/en/formal-verification-inventory-z3.svg"><img src="/assets/visuals/vde/en/formal-verification-inventory-z3.svg" width="880" height="510" loading="lazy" alt="Subtracting one from zero in eight bits gives 11111111. Adding one loses the ninth bit. Widening before addition reveals 256 instead of zero." style="max-width:100%;height:auto" /></a>

<iframe src="/assets/interactive/vde/index.html?lab=7&amp;lang=en" title="Compare modular and widened sums" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

We can expose the difference by widening each operand by one bit before addition. Two eight-bit quantities can sum to at most 510, which fits in nine bits. Widening after addition is too late. The modular result has already lost the carry.

In `stock.cpp`, `z3::zext(out, 1)` adds a leading zero and preserves the unsigned interpretation. Here are the last three results.

<div class="overflow-x-auto" role="region" aria-label="Table 3 · Compare modular and widened sums" tabindex="0">

| Question about bit vectors | Result |
|---|---|
| Can `(s − q) + q = s` fail when all operations use eight bits? | `unsat` |
| For zero and one, can the identity hold while the widened sum fails? | `sat` |
| With unsigned `0 < q ≤ s`, can the widened sum fail? | `unsat` |

</div>

We explicitly chose modular semantics. A language or an operation with overflow checks could signal an error instead of producing 255. Applying the result to code requires identifying the operation actually executed.

## From the mathematical step to the store

If we start with `s = n`, `h = 0`, and `n ≥ 0`, the invariant holds. If each valid reservation preserves it and rejections leave quantities untouched, we can reason by induction over any finite sequence of these steps. That argument depends on describing every transition that changes inventory.

The store calculates committed quantity by summing rows. We’d need to justify that each row represents a distinct intention, that reservation and debit commit together, and that database limits accommodate the results. The [fixed debit bug](/en/posts/all-tests-pass-inventory-wrong) can coexist with a flawless proof of the correct formula. The implementation executes a different transition.

Try replacing `left` with `stock` and `next` with `held`, leaving both unchanged. The conservation query still finds no violation. Add `next - held == qty` as a requirement for success and look for a case where it fails. Now we have a precise reason to require an accepted reservation to produce an effect.

For an operation this small, a paper derivation may suffice for many teams. I find a solver especially useful when changing assumptions and rerunning queries. When do we actually need to run them again? What if we update SQLite tomorrow without changing a single formula?

---

**Testing VDE · 07 of 10**

Previous · [The customer has paid, but our application still doesn’t know](/en/posts/payments-retries-lost-response)

Next · [When do yesterday’s test results stop being useful?](/en/posts/continuous-integration-test-evidence)
