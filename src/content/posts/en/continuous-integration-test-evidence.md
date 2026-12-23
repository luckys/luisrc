---
id: VDE-08
title: "When do yesterday’s test results stop being useful?"
published: 2026-12-23T12:08:00Z
locale: en
translationKey: vde-08
slug: continuous-integration-test-evidence
draft: true
status: draft
description: "An SQLite update leaves some evidence intact and calls for other checks to run again. Build a small acceptance rule for CI."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: Designing Software We Can Verify"
tags: [vde, software-engineering, ci-cd, testing, automation]
---

Yesterday you ran the inventory tests and saved the results. Today an SQLite update arrives. The function calculating how many units remain after a reservation is identical. So is the SQL query.

If you had to approve the change, what would you run again?

For our lab, “everything” is a reasonable answer. The examples are small and we’d probably spend longer debating selection than executing them. The question gets interesting when a check requires preparing a large database, starting several services, or borrowing a machine shared by five teams.

In this **VDE** experiment I want to explore an idea I still need to evaluate in a real continuous integration pipeline. Can we explain why an earlier result remains useful and recognize when we’ve lost the grounds for reusing it?

## What we lose by recording only the result

Imagine a pull request with one line saying “Inventory verified.” That might refer to six schedules involving two buyers, seven SQLite tests, or a mathematical query in Z3. Each addresses a different objection.

If we’re investigating a race between connections, we want to know which engine ran, how the transaction started, and where the two processes met. If we’re questioning the debit formula, we want the expression, domain, and preconditions. Even an exceptionally detailed report about one check may be irrelevant to another.

In the lab we’ll record five things before running anything.

<div class="overflow-x-auto" role="region" aria-label="Table 1 · Change a verification input" tabindex="0">

| Field | Arithmetic check | Persistence check |
|---|---|---|
| Identifier | `INV-1.step` | `INV-1.db` |
| Subject | Integers in the model | SQLite adapter |
| Method | SMT query | Integration test |
| Inputs | Formula and assumptions | Code, schema, engine, and cases |
| Required result | Property proved in the model | Examples ran successfully |

</div>

Then we’ll attach the observation and a reference to a file someone can inspect. On a small project those details might already exist in the job configuration, the test report, and the revision ID. I’d start by linking what’s available.

## When an old claim remains true

In the [Z3 article](/en/posts/formal-verification-inventory-z3) we studied subtraction over mathematical integers. Updating SQLite leaves that proposition intact. Our run against the previous engine remains a valid historical observation. What we need to decide now is whether it describes the engine we plan to deploy.

Imagine another change. The adapter starts storing quantities in an unsigned eight-bit field. The integer proof retains its meaning. We’ve lost the justification for applying the result to quantities that might overflow. Tracking changes only in `stock.cpp` would miss the problem.

<a href="/assets/visuals/vde/en/continuous-integration-test-evidence.svg"><img src="/assets/visuals/vde/en/continuous-integration-test-evidence.svg" width="880" height="510" loading="lazy" alt="The reservation policy affects both branches. The formula affects the model and SQLite affects the adapter. Both need current evidence." style="max-width:100%;height:auto" /></a>

Here **dependency** has a practical meaning. Could changing this input alter what the check means or what it observes? The answer might include a product policy, a configuration variable, or a dataset that no compiler imports.

Try changing only the input generator. The implementation can be identical and the job can still exercise a thousand cases. Accidentally dropping purchases that exactly exhaust stock removes a key boundary while keeping the counter unchanged.

<iframe src="/assets/interactive/vde/index.html?lab=8&amp;lang=en" title="Change a verification input" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

## Describing what we know without inventing a quality scale

These labels are conventions for the experiment. A team could use others while retaining the relevant distinctions.

<div class="overflow-x-auto" role="region" aria-label="Table 2 · Change a verification input" tabindex="0">

| Result | What it tells us |
|---|---|
| `TESTED` | The specified examples produced the expected results |
| `EXHAUSTIVE` | We covered the entire stated finite domain |
| `PROVED` | We proved a proposition under stated assumptions |
| `FAILED` | An observation contradicted the criterion |
| `UNKNOWN` | The run ended without resolving the question |
| `NOT_VERIFIED` | A required check is missing |
| `STALE` | The result corresponds to inputs that have changed |
| `NOT_APPLICABLE` | A prior decision justified excluding this obligation |

</div>

Running all 48 cases for a simplified selector is exhaustive for that table. One integration test might reveal that the application never calls the selector. Which provides stronger evidence? It depends on the claim we’re defending.

A test finding two charges also differs from a runner exhausting memory. Both may justify stopping a release. For the first I’d investigate payment logic. For the second I’d start by recovering a valid execution.

## A small program that rejects incompatible evidence

The [examples repository](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) includes the [files and tests for this article](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/en/vde-08/README.md). Run the commands from `packages/verification-driven-engineering/`.

`decision.py` uses synthetic data. You can run it without connecting the repository to a CI platform.

```bash
python3 -B decision.py
```

The program prepares a plan with the two checks above and a collection of observations. The `blockers` function receives them separately. It returns an empty dictionary when it finds no impediments within its rules. If a check is missing, we need to know which one.

After validating the ID, the loop in `blockers` compares the observation with what we requested.

```python
expected = required[key]
if (result.subject, result.method) != (expected.subject, expected.method):
    issues[key] = "MISMATCH"
elif not result.artifact:
    issues[key] = "NOT_VERIFIED"
elif result.inputs != expected.inputs:
    issues[key] = "STALE"
elif result.status != expected.expected_status:
    issues[key] = "UNMET"
```

`UNMET` means the acceptance criterion hasn’t been satisfied. We still need the original result to tell a failure from a timeout. `MISMATCH` identifies a different mistake. A perfectly valid PostgreSQL test may have been attached to a request to examine SQLite.

The program also checks that the plan has content, keys are unique, and the report doesn’t hide an absent check. If we allowed two results for one ID, changing the order in which the program reads a report containing a failure and a success could change the decision. For retries I’d preserve the history and define which attempt applies to the revision under evaluation.

All seven lab tests pass. One supplies only the mathematical result and expects the missing adapter check to be flagged. Another retains the success label and changes the input from `adapter-v1` to `adapter-v0`. The result becomes stale.

## A string can fool our program

In a copy of `decision.py` replace `database.log` with `file-that-does-not-exist.log`. As long as the field contains text and the other data matches, the program will still accept the observation.

This example checks correspondence between records. Someone still needs to establish where they came from. In a real integration I’d have the execution system associate each job with the revision it fetched, record effective versions, and retain retrievable files. The code being evaluated shouldn’t be the sole authority on how it was evaluated.

[SLSA’s provenance documentation](https://slsa.dev/spec/v1.2/provenance) explains how to relate an artifact to its build process. Even with reliable provenance, someone must still review whether the test detects the defect we care about.

## Trying job selection before depending on it

I’d keep the full run. In parallel I’d calculate which jobs the selector would have chosen and record differences without using the selection to approve changes yet. For each failure in the full run I’d ask whether the selection would have caught it.

Suppose we modify a migration that changes a quantity’s type. The selector recognizes only application files and skips persistence tests. The full run catches a conversion error. We need to fix that dependency and preserve the change as a test of the selector itself before counting time savings.

If the dependency map is incomplete or costs more to maintain than the jobs cost to run, I’d run the broader set. With expensive checks I’d measure machine minutes, developer wait time, and missed failures separately. Two five-minute jobs running in parallel consume ten machine minutes while the developer may wait about five.

Add a recovery obligation to the plan. Check that a run missing its result becomes unacceptable even when everything else passes. Then ask who should be able to remove the obligation. That question takes on another dimension when the agent modifying the program can also edit its tests.

---

**Testing VDE · 08 of 10**

Previous · [What can we prove about our inventory with Z3?](/en/posts/formal-verification-inventory-z3)

Next · [AI writes the code and the tests. Who checks the result?](/en/posts/ai-writes-code-and-tests)
