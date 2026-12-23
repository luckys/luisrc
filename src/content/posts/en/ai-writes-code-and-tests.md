---
id: VDE-09
title: "AI writes the code and the tests. Who checks the result?"
published: 2026-12-23T12:09:00Z
locale: en
translationKey: vde-09
slug: ai-writes-code-and-tests
draft: true
status: draft
description: "A half-cent discount helps us build an independent evaluator and design a comparison of three ways to work with coding agents."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: Designing Software We Can Verify"
tags: [vde, software-engineering, ai, agents, testing]
---

You ask an AI agent to apply a 50% discount to a three-cent product. It returns a function, several tests, and an explanation of why the customer should pay two cents.

The store expects to charge one. Who got it wrong?

Before opening the code, we need to know which quantity gets rounded. Calculate the final price and you get one and a half cents, which you could round up to two. Round the discount first, subtract two from the original three, and you’re left with one. Both calculations admit a reasonable explanation and a consistent test suite.

This is a fictional example. We’ll use it to design an evaluation for agent-generated code. I’ve run the evaluator against implementations written for this lab. **The comparison of agents and workflows is still pending.** That distinction matters especially in a series investigating whether the evaluation method itself is useful.

## When a persuasive explanation comes too early

Imagine the original requirement just said “apply the percentage and round to the nearest cent.” A developer could have made the same choice as the agent. Asking for more tests under that interpretation could reinforce it. Another reviewer might reach the same conclusion after reading the patch first.

I’d start with two example receipts agreed with whoever defines the promotion. One should illustrate the common case and the other should make the interpretations diverge. I’d freeze both before evaluating an implementation.

<div class="overflow-x-auto" role="region" aria-label="Table 1 · Where should we round the discount?" tabindex="0">

| Original price | Promotion | Rounded discount | Customer pays |
|---|---|---|---|
| €100.00 | 10% | €10.00 | €90.00 |
| €0.03 | 50% | €0.02 | €0.01 |

</div>

Both algorithms agree on the first receipt. The second separates a business decision from a programmer’s preference. We’ve chosen to round the discount, taking ties upward. Other stores use other rules. We haven’t specified how to distribute an order-wide discount across invoice lines either.

<iframe src="/assets/interactive/vde/index.html?lab=9&amp;lang=en" title="Where should we round the discount?" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

## Building an independent check

We’ll represent prices in whole cents and percentages in basis points. A basis point is one ten-thousandth, so 50% is 5,000 points. The function takes a pair `(cents, bps)` of integers between zero and ten thousand. It must return another integer.

For nonnegative quantities, adding half the divisor before integer division rounds ties upward. At three cents and 5,000 points, `(15000 + 5000) // 10000 = 2` cents of discount. Subtract those two cents from the price.

I wrote both interpretations as controls in `evaluate.py`.

```python
def correct(amount, rate):
    return amount - (amount * rate + 5000) // 10000


def wrong(amount, rate):
    return (amount * (10000 - rate) + 5000) // 10000
```

The evaluator uses ten separately tabulated answers. Calling `correct` to calculate each expectation would allow an accidental edit to change both the criterion and one of the candidates we use to test it.

The [examples repository](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) includes the [files and tests for this article](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/en/vde-09/README.md). Run the commands from `packages/verification-driven-engineering/`.

You can reproduce the local comparison with Python 3 without accessing a model.

```bash
python3 -B evaluate.py demo
python3 -B evaluate.py
```

The first implementation matches all ten answers. The second fails at positions 2, 3, and 8, representing one cent at 50%, three cents at 50%, and five cents at 10%. All three discrepancies share one cause. The second command runs three tests of the evaluator, including another control that truncates the discount.

The shape of the response matters. An incomplete list shouldn’t earn a perfect score by getting its only example right. And in Python `False == 0` is true. Since we requested integer amounts, we check the type first.

## What I’d keep outside the agent’s workspace

On a real task I’d expect an agent to write tests, fix code, and retry. That cycle lets it catch its own mistakes. To study the result I’d also keep a reference that stays stable across attempts.

<a href="/assets/visuals/vde/en/ai-writes-code-and-tests.svg"><img src="/assets/visuals/vde/en/ai-writes-code-and-tests.svg" width="880" height="510" loading="lazy" alt="An agent receives a task and writes a patch. An independent evaluator checks the resulting amounts against a separate table." style="max-width:100%;height:auto" /></a>

There’s a practical consequence. An agent that discovers a contradictory reference example should be able to flag it. A person reviews the rule and decides whether to correct it. I’d then repeat the comparison for all affected solutions using the revised criterion. Changing only the failing expectation in one run would make results hard to compare.

[Anthropic’s guide to evaluating agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) distinguishes observing how an attempt unfolds from checking the resulting state in the environment. The discount explanation may help us review the reasoning. The receipt tells us whether the customer paid the agreed amount.

## Trying the process with a candidate

`agent-brief.md` contains the Spanish task and `agent-brief.en.md` its English version. The solution must provide `total(cents, bps)` in `candidate.py`. To rehearse without AI, copy either of the functions above under that name, preserving argument order.

First prepare the inputs in the evaluator’s directory.

```bash
python3 -B evaluate.py inputs > inputs.json
```

In another directory place only `runner.py`, `inputs.json`, and a reviewed candidate. The runner calls the function once per pair and writes a list in the same order.

```bash
python3 -B runner.py < inputs.json > outputs.json
```

Return only `outputs.json` to the evaluator’s directory and run the comparison.

```bash
python3 -B evaluate.py outputs.json
```

The program reports failing positions and exits with an error when it finds discrepancies. The runner imports candidate code. Separate directories help organize the exercise, but a directory alone doesn’t isolate an unknown program. Review external patches and use a disposable environment with limited resources, no secrets, and no write access to the evaluator.

Keep complete outputs and execution failures. If a candidate never finishes, there won’t be a valid list for `grade`. Record that attempt too. Omitting it because it never produced a score can favor the least stable variants.

## The experiment we still need to run

I’d like to compare three instructions on the same task, with the same rounding requirement throughout. You’ll find the variants in the brief.

<div class="overflow-x-auto" role="region" aria-label="Table 2 · Where should we round the discount?" tabindex="0">

| Group | Additional instruction |
|---|---|
| A | Solve the task as usual and explain the decision |
| B | Use TDD and retain the sequence of failing test, implementation, and refactoring |
| C | State the property, show that a test catches a plausible defect, and describe the scope of the evidence |

</div>

Group A might write tests on its own. Group B might find excellent counterexamples. I wouldn’t prevent either. I’d record both the assigned instruction and the observed workflow so we can explain what we’re comparing.

Before starting, I’d fix the model version, budget, tools, initial repository revision, and retry limit. Each attempt would start with a fresh conversation. I’d vary group order and use more than one problem family, perhaps adding state synchronization and recovery after interruption.

These ten published examples are for practice. Measuring generalization requires held-out cases and tasks whose documentation doesn’t reveal the solution to the agent. If the participant can read this article, getting all ten receipts right means something quite different.

## What I’d want to publish

I’d measure how many faulty changes each procedure accepts, how many correct ones it blocks, which distinct defects survive, and how much human review it takes. I’d also record runtime, tokens, provider cost, and abandoned attempts. A solution that takes five attempts can end with the same functional result as one that gets it right the first time.

I wouldn’t count the three receipts that fail because of rounding the final price as independent discoveries. Nor could we attribute an advantage to VDE if group C received better business examples. Studying that effect would require another experiment.

To challenge the evaluator, write a third function that charges full price except on the ten published inputs. It will pass the table. Now find a receipt that contradicts it and keep it outside the candidate’s reach. That contrived function illustrates what a perfect result on a known list leaves unanswered. What will this program do with the next order?

---

**Testing VDE · 09 of 10**

Previous · [When do yesterday’s test results stop being useful?](/en/posts/continuous-integration-test-evidence)

Next · [How to try Verification-Driven Engineering and decide whether it’s worth the effort](/en/posts/evaluating-verification-driven-engineering)
