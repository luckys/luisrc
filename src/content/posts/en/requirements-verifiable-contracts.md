---
id: VDE-03
title: "How to turn a vague requirement into a verifiable contract"
published: 2026-12-23T12:03:00Z
locale: en
translationKey: vde-03
slug: requirements-verifiable-contracts
draft: true
status: draft
description: "An old response overwrites newer data. Test the same rule in JavaScript, TypeScript, Python and Rust and see where its protection ends."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: Designing Software We Can Verify"
tags: [vde, software-engineering, javascript, typescript, python, rust]
---

You open a store dashboard and see express shipping turned off. A colleague just enabled it and asks you to refresh. For a moment the switch shows “on.” Without another click, it flips back to “off.”

Did the save fail? The server may have the right value while your browser processes two replies in the wrong order.

For this third installment of the **Verification-Driven Engineering (VDE)** experiment, let’s take a requirement you might encounter in almost any application. “The user should always see the latest information.” What data does a program need to fulfill that promise, and how much can we check in JavaScript, TypeScript, Python, and Rust?

## There are at least three different orders

Suppose the dashboard fetches the settings when it opens and again when the tab regains focus. The second request starts 100 milliseconds after the first. The first takes 700 milliseconds. The second takes 80.

The second response arrives at 180 milliseconds. The first finishes at 700. If each handler stores whatever just arrived, the last write belongs to the first request.

<a href="/assets/visuals/vde/en/requirements-verifiable-contracts.svg"><img src="/assets/visuals/vde/en/requirements-verifiable-contracts.svg" width="880" height="510" loading="lazy" alt="A returns revision 11 at 700 ms. B returns revision 12 first at 180 ms. Applying both in arrival order rolls the display back to 11." style="max-width:100%;height:auto" /></a>

We know when each request began and when we received the reply. We still need to know **which version each one read**. The first might wait for a connection and reach the server after the second. It could also read from a lagging replica. The order of dispatch, reads, and arrivals can all differ.

<iframe src="/assets/interactive/vde/index.html?lab=3&amp;lang=en" title="Change the response order" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

Sometimes remembering which request started last is enough. If you type “house” into a search box and then change it to “houses,” you probably want to discard results for the earlier query even if the server calculated them more recently. There you’re ordering user intentions. With shared settings we care about the order of changes to the resource.

## Turning “latest” into a decision the application can make

Ask the server for a complete snapshot of the switch and a revision that increases with every change. Revisions are comparable only within one resource. We’ll use integers from 0 to 65,535 with no resets or wraparound. Valid values are `on` and `off`.

The first version initializes the cache. After that, we need to decide what to do with two valid snapshots. We can check a narrower promise locally. **Once we’ve observed a revision, an older reply must never replace it.**

That allows us to keep revision 12 even if an unseen revision 13 already exists. If the product requires us to learn about 13 within five seconds, we’ll need to study refresh frequency, outages, and delivery. A function comparing two numbers can’t discover a value it never receives.

<div class="overflow-x-auto" role="region" aria-label="Table 1 · Change the response order" tabindex="0">

| Current state | Reply | Decision | State kept |
|---|---|---|---|
| 2, off | 1, on | Stale | 2, off |
| 2, on | 2, on | Duplicate | 2, on |
| 2, on | 2, off | Conflict | 2, on |
| 2, off | 3, on | Applied | 3, on |

</div>

The third row calls for a design decision. Two different values claiming the same revision break our agreement. Keeping the original and signaling a conflict lets the caller consult an authoritative source. Overwriting it or treating the event as a duplicate would hide useful diagnostic information.

## Why return a decision alongside the data?

In `revisions/revision.mts` I’ve separated comparison from HTTP requests, the cache, and the UI component.

```typescript
type Snapshot = Readonly<{ revision: number; value: 'on' | 'off' }>
type Decision = {
  status: 'applied' | 'stale' | 'duplicate' | 'conflict'
  state: Snapshot
}

export function reconcile(current: Snapshot, incoming: Snapshot): Decision {
  if (incoming.revision > current.revision) {
    return { status: 'applied', state: incoming }
  }
  if (incoming.revision < current.revision) {
    return { status: 'stale', state: current }
  }
  const status = incoming.value === current.value ? 'duplicate' : 'conflict'
  return { status, state: current }
}
```

When revisions and contents match, applying the update again leaves the switch in the same position. Why distinguish the two outcomes? Imagine the caller shows a notification or rebuilds an index every time it receives `applied`. A test that checks only the switch would miss that repeated work.

A higher revision may also carry an unchanged value. Someone might have enabled and disabled shipping while you were offline. Discarding the response because the boolean hasn’t changed leaves an old revision in the cache. An intermediate response might pass the filter later and alter the display.

Try starting at `2, off`, receiving `4, off` and finally `3, on`. The display should stay off and remember revision four. That’s a useful sequence for reviewing an optimization that skips unnecessary renders.

## What each language can guarantee

In the [series on learning other languages](/en/posts/choosing-python-go-rust-conclusion), we used one sales report to understand different decisions. Here we’ll even share the expected data. Switching languages helps us see when an error can be caught.

### JavaScript and the input that breaks an obvious deduction

The comparison assumes both revisions are integers in our domain. If one is `NaN`, both `>` and `<` return false, leading us to the branch reserved for equality. Two strings can also compare lexicographically, so `'10' < '2'` returns true.

For external data I’d check `Number.isInteger(revision)` and both bounds before calling the function. I’d also validate identity and value. The lab’s `cases.csv` reader trusts a controlled file. A public API needs its own validation.

### TypeScript and what happens at runtime

`Snapshot` lets the compiler catch a call that passes `'disabled'` directly. The `number` field still admits fractions and out-of-range values. A type assertion on incoming JSON can hide a bad input too.

Here Node can [strip the type syntax](https://nodejs.org/api/typescript.html) before executing the module. We run `tsc` separately for static checks. Try temporarily returning `'applid'`. The compiler catches it even if that branch never executes.

### Python and which integers belong in the domain

In `revisions/revision.py` the snapshot is a named tuple. Annotations document the agreement. At a JSON boundary there’s an easy detail to miss. In Python [`bool` is a subclass of `int`](https://docs.python.org/3/library/stdtypes.html#boolean-type-bool). A check using only `isinstance(value, int)` accepts `True`.

If the format allows only native integers, `type(value) is int` plus the range expresses the restriction. A library accepting other numeric types may prefer explicit normalization. Decide which inputs can reach the comparison.

### Rust and where representation stops helping

In `revisions/revision.rs` we use [`u16`](https://doc.rust-lang.org/std/primitive.u16.html) and a boolean. Once the conversion succeeds, the type excludes fractions and negative integers. Comparison produces an `Ordering` and the compiler requires us to handle its variants.

```rust
match incoming.revision.cmp(&current.revision) {
    Ordering::Greater => ("applied", incoming),
    Ordering::Less => ("stale", current),
    Ordering::Equal if incoming.value == current.value => ("duplicate", current),
    Ordering::Equal => ("conflict", current),
}
```

The type can’t tell whether two snapshots belong to different stores. If the server goes from 65,535 to zero, we’ve also broken a key assumption. Widening the counter may postpone the problem. When resets are legitimate, we need an identity for each generation and a way to recognize replies from before the reset.

## Ten shared cases and a one-character change

The [examples repository](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) includes the [files and tests for this article](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/en/vde-03/README.md). Run the commands from `packages/verification-driven-engineering/`.

Choose the commands for the tools you have. I used Node 26.15.1, TypeScript 5.9.3, Python 3.12.3, and Rust 1.100.1.

```bash
node revisions/check.mjs
tsc --strict --noEmit --target es2022 --module nodenext revisions/revision.mts
python3 -B revisions/revision.py
rustc --edition 2021 --test revisions/revision.rs -o revision-test
./revision-test
```

`revisions/cases.csv` contains ten data rows. Each implementation checks the decision and both fields of the resulting snapshot. All four pass. They share the same interpretation of a revision, so agreement alone can’t validate the table.

In a copy, change the first `>` to `>=`. In Rust, treat equality as a new update. The tests should catch it. For a duplicate, the decision will be wrong despite an identical final value. For a conflict, the previous value will also be lost.

## Frontend lab · Two promises and one screen

Both requests have already started. The buttons resolve their promises, so you can choose the exact order without guessing how long to delay the network. Press **Receive B**, then **Receive A**. Check both the revision and the value on screen. Enable the fix and repeat the sequence.

<iframe src="/assets/interactive/vde/frontend.html?case=reads&amp;lang=en" title="Out-of-order responses" loading="lazy" width="100%" height="625" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

Initially each response writes to the view. With the fix enabled, the handler compares the incoming revision with the one in effect **when the promise settles**. If both requests captured revision ten at launch, both would pass the check. A correct comparison function would receive the wrong state.

The browser test expects to see `ON · v12` first and again after A arrives. It also reverses the order. That distinguishes the fix from a program that always ignores the second response. Try comparing against the initial revision and see which sequence catches it.

Follow the [component handlers](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/verification-driven-engineering/frontend.js) and the [browser assertions](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/verification-driven-engineering/frontend.test.mjs) side by side. With Chromium installed through Playwright, run the exercise from the lab directory.

```bash
node --test --test-name-pattern=reads frontend.test.mjs
```

## A correct function and two incompatible writes

Imagine two processes reading revision ten. One proposes eleven, the other twelve. Both get `applied`. The second saves twelve, then the first saves eleven. The function honored its contract both times.

The gap lies between reading the state and publishing the decision. In a local cache we can compare inside an update that receives current state. In a database we can make the write conditional on the stored revision and consider what zero modified rows means. Distinguishing a duplicate from a conflict may also require reading the value with adequate consistency guarantees.

Add the sequence `2, off → 4, off → 3, on` using an accumulator that feeds each result into the next step. Then try skipping updates that keep the same value. If your tests distinguish the implementations, you have a concrete reason to preserve the revision even when the user sees no change.

---

**Testing VDE · 03 of 10**

Previous · [Verification-Driven Engineering: an experiment in deciding what to verify before coding](/en/posts/verification-driven-engineering-experiment)

Next · [Which actions should a user interface offer? An OpenNebula example](/en/posts/testing-ui-actions-opennebula)
