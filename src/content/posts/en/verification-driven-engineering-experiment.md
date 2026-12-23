---
id: VDE-02
title: "Verification-Driven Engineering: an experiment in deciding what to verify before coding"
published: 2026-12-23T12:02:00Z
locale: en
translationKey: vde-02
slug: verification-driven-engineering-experiment
draft: true
status: draft
description: "From Rattle and AnTT to a job queue. How much evidence would you need before accepting a change?"
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: Designing Software We Can Verify"
tags: [vde, software-engineering, software-design, tdd, formal-verification]
---

You have two jobs waiting and a worker that can handle up to three at a time. Ask for the next batch and it returns an empty list. The tests check that it never exceeds capacity or requests more jobs than are available.

An empty list satisfies both conditions. Repeat the decision every minute and you can have a perfectly orderly queue that nobody processes.

While preparing the [inventory example](/en/posts/all-tests-pass-inventory-wrong), I wondered which input was missing. Here we could test every queue size and still accept the answer. Something is missing from our description of the job.

I’m using **Verification-Driven Engineering**, or **VDE**, as a working name for an idea I’m exploring. This is a personal experiment. I’m still figuring out whether it helps a team and which changes would end up costing more work than it saves.

## The question that took me from Rattle to a job queue

The idea came from studying [Rattle and AnTT](https://github.com/anthropics/rattle). I was particularly interested in what happens when a function relies on a condition someone else must establish.

Imagine a function that accesses an array element. It could require a valid index. That **precondition** makes the body easier to reason about. In return, every caller needs to establish that the position exists. If the collection can change between the check and the access, we also need to explain what prevents that.

The function can promise to return the element at that position. This **postcondition** describes a normal return. Whether the function terminates, can fail, or might change other data are separate questions. In a web application, guaranteeing that every response has a valid format still allows a request to wait forever.

The [Rattle guide](https://github.com/anthropics/rattle/blob/main/rattle/docs/GUIDE.md#contracts) shows how the specification and program give rise to obligations. Rattle works with an intermediate representation of the program. [AnTT](https://github.com/anthropics/rattle/blob/main/antt/README.md) lets you express propositions and check proofs using dependent types.

What does “dependent” mean here? Imagine you want an integer and a justification that it fits within a particular collection. The proposition depends on both the index and the length. A proof that two is less than five works for that pair. It won’t help with a two-element collection.

There’s quite a distance between that process and a Python test. I haven’t used Rattle to verify these applications. What I’d like to bring to a code review is the habit of asking **what remains to be justified, who can do it, and what the answer depends on**.

[Rattle’s trust model](https://github.com/anthropics/rattle/blob/main/rattle/docs/THREAT_MODEL.md) is useful reading on the limits of a verification claim. Even with tools that check proofs, a specification can describe something different from what the user needs.

## Completing the contract forces a product decision

Let `s` be the number of available jobs, `q` the worker’s batch capacity, and `r` the number selected. All three are nonnegative integers. Assume any job can run and the worker should use all available capacity.

That last sentence is a product decision. If we needed to fill a truck to make a journey worthwhile, returning zero with two parcels and three spaces might make sense. Before talking to operations, we could defend either design.

<div class="overflow-x-auto" role="region" aria-label="Table 1 · Find a batch that breaks the contract" tabindex="0">

| Condition | What it protects | What could happen without it |
|---|---|---|
| `0 ≤ r ≤ s` | There are enough jobs | We might promise nonexistent work |
| `r ≤ q` | Worker capacity | We might overload the worker |
| `r = s` or `r = q` | Empty the queue or fill the batch | Work and capacity might both go unused |

</div>

Why does the third condition help? With two jobs and three slots, the result must be two or three. The first condition rules out three. With five jobs and three slots, the second rules out five. When the quantities match, both alternatives mean the same number. We’ve just derived a tiny implementation, the minimum of the two inputs.

We can discuss the behavior with operations independently of how we calculate it. Reserving one slot for urgent work would change effective capacity. Before subtracting one we’d need to agree on what happens at zero capacity.

## A lab with 25 inputs and three implementations

The [examples repository](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) includes the [files and tests for this article](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/en/vde-02/README.md). Run the commands from `packages/verification-driven-engineering/`.

In `batch.py` you can read the two versions of the contract separately.

```python
def limits(pending, capacity, result):
    return 0 <= result <= pending and result <= capacity


def full(pending, capacity, result):
    return limits(pending, capacity, result) and result in (pending, capacity)
```

The program tries queue sizes and capacities from zero through four. Five possibilities on each side give us 25 pairs. Run it with Python 3.

```bash
python3 -B batch.py
```

<div class="overflow-x-auto" role="region" aria-label="Table 2 · Find a batch that breaks the contract" tabindex="0">

| Implementation | Limit violations | Full contract violations |
|---|---|---|
| Choose the minimum | 0 | 0 |
| Always return zero | 0 | 16 |
| Take the whole queue | 10 | 10 |

</div>

The 16 cases occur when both inputs are positive. Each side has four positive values. The ten in the third row come from taking too many jobs. At zero capacity four queues are too large, then three, two, one, and none.

<iframe src="/assets/interactive/vde/index.html?lab=2&amp;lang=en" title="Find a batch that breaks the contract" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

Try an empty queue with capacity four. Always returning zero happens to work. A **counterexample** requires a specific input and result that contradict the property. Suspicious code gives us a direction. We still need to find where it fails.

## What I’d try in a pull request

We could fill out a form for every function. For this batch calculation much of it would repeat the code. I find it more useful to start with the decision. Can I replace the worker’s batch calculation?

<a href="/assets/visuals/vde/en/verification-driven-engineering-experiment.svg"><img src="/assets/visuals/vde/en/verification-driven-engineering-experiment.svg" width="880" height="510" loading="lazy" alt="A risk motivates a property. Check that it catches a fault, test the change and review the scope. A policy change reopens the contract." style="max-width:100%;height:auto" /></a>

For the pure function I’d leave a short review note.

> The worker should fill the batch whenever eligible work exists. Given two jobs and three slots, choose two. A version returning zero must fail. Check the 25 small pairs and review the branches for larger quantities. Revisit eligibility if we introduce priorities.

The note captures four decisions I want to evaluate throughout the series.

1. **Choose the obligation.** Name an observable claim and when it must hold. Here we inspect batch size at return.
2. **Check the criterion.** Introduce a plausible error and see whether the check distinguishes both behaviors for the intended reason.
3. **Describe the evidence.** Keep the result with the rule version, inputs, and implementation. Record what change would require another look.
4. **Decide how much to invest.** Agree on which doubts justify another check and when to stop. If essential evidence is missing, narrow the scope we’re willing to accept.

Deploying the entire worker raises another objection. Two processes might count the same jobs and both take the first batch. The calculation would still be correct. Now I need to observe how job IDs are assigned in a shared queue. Changing the question changes the experiment.

## What does this add if we already practice TDD?

If you practice test-driven development, you may already have written the two-job example before implementing the minimum. I’d keep the cycle of a failing test, a fix, and refactoring. An existing defect may already provide a useful control.

Business examples fit naturally into BDD. Design by contract helps distribute responsibilities. Property-based tests explore inputs and mutation testing can challenge the criterion. We can use any combination that serves the task.

My hypothesis is narrower. Does it help a reviewer to see the fault, the check that distinguishes it, the assumptions that invalidate the evidence, and the cost we’re willing to accept together? Where a team already has this information handy, duplicating it in a document seems unlikely to help.

The name has precedents too. [Kordon and Thierry-Mieg](https://www.lip6.fr/fabrice.kordon/pdf/2010-frommonterey08.pdf) studied verification using engineering models. Other work covers [verification-driven hardware design](https://csl.yale.edu/~rajit/ps/verification.pdf) and [assurance arguments linking claims to evidence](https://arxiv.org/abs/2405.15800). I’m using the term to identify this practical experiment and make it easier to discuss.

## What would make me drop the idea?

If comparable reviews catch the same faults, take longer, and still leave us unsure about residual risk, I’d drop part of the process. That’s why I want examples of checks that turn out to be ineffective. Here the limits alone let an idle worker through.

Try changing the requirement. The worker may start only when it has two jobs, unless it has received a shutdown signal. Find two situations with identical queue size and capacity that require different answers. You’ll have discovered a missing function argument before writing the solution.

---

**Testing VDE · 02 of 10**

Previous · [Introducing Verification-Driven Engineering: What Convinces Us That a Change Works?](/en/posts/all-tests-pass-inventory-wrong)

Next · [How to turn a vague requirement into a verifiable contract](/en/posts/requirements-verifiable-contracts)
