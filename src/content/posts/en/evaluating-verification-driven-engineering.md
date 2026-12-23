---
id: VDE-10
title: "How to try Verification-Driven Engineering and decide whether it’s worth the effort"
published: 2026-12-23T12:10:00Z
locale: en
translationKey: vde-10
slug: evaluating-verification-driven-engineering
draft: true
status: draft
description: "Design a pilot with comparable changes, known defects, review time and unnecessary blocks. Includes fictional data and a review template."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: Designing Software We Can Verify"
tags: [vde, software-engineering, teams, experimentation, software-quality]
---

One code review changes the text on a button. Another changes what happens when the store loses a payment response. How long would you spend checking each one?

Before you answer, imagine that the first button used to say “Continue” and now says “Confirm purchase.” Perhaps we’re fixing a wording mistake. Perhaps the customer is about to make a commitment they previously didn’t understand. The size of the Git diff tells us little about the consequences of getting it wrong.

I started this series wondering whether it pays to ask a question before implementing a solution. **What plausible error could get past our checks, and how would we recognize it?** After preparing the labs I have better examples to explain the idea. I still can’t tell you how much time a team using it would save or how many incidents it would prevent.

That’s why I’d like to close this first series on **Verification-Driven Engineering** with an experiment that could also give us an unfavorable result.

## What we know after the labs

In the [inventory example](/en/posts/all-tests-pass-inventory-wrong), a new test caught a fixed debit that survived the first six. In the [action selector](/en/posts/testing-ui-actions-opennebula), comparing actions in both directions revealed an empty menu. In [PostgreSQL](/en/posts/concurrent-inventory-last-item), two transactions left zero units and two reservations when they wrote balances calculated from old data.

Each case lets us reproduce a mechanism. We chose the defects and know the conditions that expose them. That helps us teach the problem and limits our ability to evaluate the method. The person building an example knows a great deal about which test will distinguish the versions.

In particular, we don’t know what another developer would have done with their usual review process. They might have spotted the fixed debit immediately. They might have needed another explanation. Making a recommendation requires comparing decisions under conditions closer to the team’s work.

## What I’d try in a pull request

Start with a family of frequent changes, such as the rules governing which operations a dashboard offers. Find a decision the reviewer already has to make and add the smallest piece of information that might change it.

For missing actions I’d leave a note like this.

> A pending VM should offer Hold when both the view and permissions enable it. An empty selector passed the previous test. The new case requires the action to appear and still rejects unauthorized actions. The test covers one machine. Revisit the menu expectations if the multiple-selection policy changes.

That fits in an existing description. If the regression test reproduces the original incident well, I’d use the incident as the control. Inventing another fault just to complete a template seems unnecessary.

The [examples repository](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) includes the [files and tests for this article](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/en/vde-10/README.md). Run the commands from `packages/verification-driven-engineering/`.

There’s an editable template in `review.en.md` with space for cost, the remaining question, and who can resolve it. You can leave answers in code, tests, or a design decision and link them from the review.

## How much verification is enough?

I find three questions useful. What could we lose if we’re wrong? How soon would we notice? Could we undo the effect? A visible, reversible operation gives us different options from a charge discovered only during reconciliation.

<div class="overflow-x-auto" role="region" aria-label="Table 1 · Estimate review costs" tabindex="0">

| Change | First check I’d try | Reason to expand |
|---|---|---|
| Action label | Read it in context and check its accessible name | The action represents an irreversible decision |
| Calculation | A common case and one that separates two formulas | Multiple numeric representations or tricky boundaries |
| Permission policy | Check for missing and extra actions | Several entities or tenants affect the policy |
| Shared reservation | Force two operations to compete for the last unit | Results vary across adapters or isolation levels |
| External payment | Lose a response and count effects outside the store | Automatic recovery, expiration, or third-party involvement |

</div>

The budget needn’t be a quota of tests. For a small rule we might agree to review a table and spend a few minutes on a contradictory example. For a payment we may also need a recovery rehearsal. If time runs out before an essential check, we can split off an independent change or postpone the affected operation. The uncertainty survives the delivery deadline.

With TDD, use the first failure as a starting point. In BDD, conversations about examples can clarify the criterion before implementation. In Scrum or Kanban I’d start while preparing the work and return to the same question during review. A new ceremony carries a cost we’d also need to justify.

## A pilot that lets us compare decisions

<a href="/assets/visuals/vde/en/evaluating-verification-driven-engineering.svg"><img src="/assets/visuals/vde/en/evaluating-verification-driven-engineering.svg" width="880" height="510" loading="lazy" alt="Two reviewers use different procedures on the same change. A separate reference lets us compare decisions, mistakes and minutes." style="max-width:100%;height:auto" /></a>

I’d select historical fixes with documented causes, recover the earlier versions, and include correct changes too. If every example contains a bug, a reviewer who blocks every release will appear to have a perfect record.

One person prepares the cases and holds back the checks used to judge decisions. Two different reviewers receive the same starting change. One follows the usual process. The other adds the short contract and counterexample. On the next task they swap procedures. I’d avoid showing anyone the same defect twice since they’d probably remember the answer.

Agree upfront on the time available, what counts as detection, and how to record inconclusive reviews. Keep existing mandatory checks in both groups. An environment outage deserves a separate record from an incorrect review decision.

Next I’d try new changes in observation mode. We’d keep our existing release process and record which decisions the proposal would have changed. Each discrepancy needs review. We might uncover a missed defect, a misinterpreted requirement, or an unnecessary check.

## A lab with six fictional changes

In `pilot.csv` I’ve prepared six fictional pairs. Three changes have known defects and three are correct under the chosen criterion. Each row records the reference, both decisions, and minutes of active review.

```bash
python3 -B pilot.py
```

The program checks for unique IDs, recognized decisions, and nonnegative times. It handles complete pairs with known reference outcomes. Use this dataset to practice interpreting the comparison.

<div class="overflow-x-auto" role="region" aria-label="Table 2 · Estimate review costs" tabindex="0">

| Fictional example | Usual process | Trial |
|---|---|---|
| Faulty changes blocked | 1 of 3 | 2 of 3 |
| Correct changes blocked | 0 of 3 | 1 of 3 |
| Total active minutes | 40 | 57 |

</div>

We could say detection doubled. I find it more informative to say that in these fictional data we catch one extra defect, mistakenly block one correct change, and spend 17 additional minutes reviewing. We still need to know the cost of resolving the block and the consequences of the missed defect.

<iframe src="/assets/interactive/vde/index.html?lab=10&amp;lang=en" title="Estimate review costs" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

Copy `pilot.csv` to `otra-muestra.csv` and change the trial decision in row `a` to `accept`. Run the program on that copy.

```bash
python3 -B pilot.py otra-muestra.csv
```

Now both procedures catch one defect out of three. The trial still takes longer and blocks a correct change. If those were the only effects we cared about, we’d have a good reason to remove the extra check and study why it didn’t help.

With real data I’d keep abandoned attempts and their causes outside this complete-pair calculation. I’d report how many were excluded and whether they cluster in one variant. Track waiting and machine time separately. For agents, include retries and human review time.

## What I’d keep and what I’d drop

An improvement in permission selectors doesn’t justify applying the same process to every styling change. If counterexamples help catch access policy mistakes, I’d keep them there. If tracking CI dependencies saves seconds and requires another file to maintain with every change, I’d go back to running the full suite.

With few cases I’d share individual examples. Studying defects that escape into production requires comparable observation periods, exposure data for each feature, and a distinction between incident severities. A quiet week on a feature nobody opened tells us very little.

The team might already do all this during review under another name. If so, I’d keep the workflow people understand best and drop the extra vocabulary.

## Your next test could come from your own project

Choose a recent fix you can share without exposing private information. Recover the previous behavior and write down which observation would have made you reject the change. Check whether the current test catches that fault and record how long it took to find out.

I’m particularly interested in cases where this approach led you to the wrong conclusion. Was the property poorly chosen? Did a test keep passing with broken code? Could you reach the same decision with less work?

If you share an example, include the requirement, minimal failure, reproduction steps, outcome, and cost. That gives us something concrete to discuss when deciding what to keep from this experiment and what to change before recommending it to someone else.

---

**Testing VDE · 10 of 10**

Previous · [AI writes the code and the tests. Who checks the result?](/en/posts/ai-writes-code-and-tests)

Back to the beginning · [Introducing Verification-Driven Engineering: What Convinces Us That a Change Works?](/en/posts/all-tests-pass-inventory-wrong)
