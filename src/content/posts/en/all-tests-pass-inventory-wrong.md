---
id: VDE-01
title: "Why I Started Exploring Verification-Driven Engineering"
published: 2026-12-23T12:01:00Z
locale: en
translationKey: vde-01
slug: all-tests-pass-inventory-wrong
draft: false
status: published
description: "How a question about reviewing an AI agent’s work led to a software engineering experiment inspired by Rattle and AnTT."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: Designing Software We Can Verify"
tags: [vde, software-engineering, testing, mutation-testing, sqlite, software-quality]
---

In my first set of notes, this idea had a much longer name. I called it *Verification-Driven Agentic Engineering*. I was trying to solve a specific problem. If I ask an AI agent to implement a feature, write the tests and fix any bugs it finds, what work do I still need to do before I can trust the result?

Take a routine request like preventing duplicate charges in an online store. The agent could disable the payment button after the first click and write a test that double-clicks it and checks that only one request goes out. I’d accept that test in a review of the button. I’d hesitate to use it to promise a customer we’d only charge them once.

Imagine the payment provider accepts the charge and the reply gets lost on the way back. The customer reloads the page and tries again. What does our application know about the first attempt now?

That example illustrates why I dropped *Agentic* from the name. I could write the code and the test myself and make exactly the same mistake. What started as a question about supervising an agent has become a design question. **What information would my application need to keep so I could find out what happened after a failure?**

## What I took from Rattle and AnTT

I found a way to think through those questions while studying [Rattle](https://github.com/anthropics/rattle), an experimental systems language, and [AnTT](https://github.com/anthropics/rattle/blob/main/antt/README.md), the proof assistant used to express its contracts and check proofs.

There’s an example in the Rattle introduction that I like for its simplicity. A function reads an element from a vector and requires the index to be in bounds. If we give it a three-element vector and ask for the second element, there’s little to discuss. Things get interesting when another part of the program supplies the index.

The function can take the validity of the index for granted because **each caller has to establish it**. As soon as I put that condition in the function’s contract, I’ve created work elsewhere in the program. In formal verification, a claim that remains to be proved is called a *proof obligation*. Rattle’s compiler generates these obligations from the program and its contracts. Some are discharged automatically. The rest need proofs.

I went back to the payment example. Suppose the payment service can recognize a retry as long as it receives the same identifier as the first time. Who makes sure that identifier survives a page reload? If each click generates a new one, the service can follow its contract to the letter and still charge twice.

That’s the habit I wanted to bring to the projects where I work with JavaScript, TypeScript, Python or Rust. When a piece of software takes something for granted, I want to follow that assumption back to the place where someone takes responsibility for making it true. Sometimes I discover that I still have to design that part.

There’s a considerable gap between the two kinds of work. In the labs in this series I’ll run tests, inject failures and, in one case, prove properties of a small model. Each result has a different scope. Even a sound proof can apply to a specification we misunderstood, as [Rattle’s trust model](https://github.com/anthropics/rattle/blob/main/rattle/docs/THREAT_MODEL.md) explains.

## Three problems that look alike when every test passes

I can think of at least three reasons I’d approve the button change and still worry about duplicate charges. Each would send me off to do a different kind of work.

**We might still disagree about the requirement.** Two purchases of the same product for the same amount a minute apart could be a retry or two legitimate orders. What distinguishes one purchase from another? If the store and I disagree, I could spend days perfecting a test that protects the wrong rule.

**We might be looking in the wrong place.** The browser counts requests. The store counts orders. The provider records charges. To find out how much the customer paid, I need to compare the order with the charges the provider accepted. Checking the button again tells me very little.

**The test may have stopped representing the system.** Say that yesterday customers could only retry from the payment page. Today a background worker also recovers pending orders. The double-click test remains useful. What’s changed is the conclusion I can draw from it about all the ways we charge customers.

In the first case, I’d talk to someone who knows the business. In the second, I’d arrange to lose the reply and query the charges independently. In the third, I’d review how the new worker identifies the attempts it recovers. If I write “needs more tests” in all three reviews, I’ve left the hardest part of the decision to the next engineer.

## What came before VDE

While putting these notes together, I found a precedent even for the name. Fabrice Kordon and Yann Thierry-Mieg used *Verification Driven Engineering* in [their work on verifying behavioral models in UML](https://www.lip6.fr/fabrice.kordon/pdf/2010-frommonterey08.pdf). They wanted to catch defects in the models used to build the system. When a mistaken decision propagates from a model into both code and tests, it’s easy for the two to agree.

We already have tools for parts of this problem in everyday development. [Design by Contract](https://www.eiffel.org/doc/eiffel/ET-_Design_by_Contract_%28tm%29%2C_Assertions_and_Exceptions) helps divide responsibilities between an operation and its caller. With [test-driven development](https://martinfowler.com/bliki/TestDrivenDevelopment.html), I can write the lost-reply example first and let the difficulty of testing it influence the design. I might discover early that I need a way to look up a payment attempt by its identifier.

[Mutation testing](https://stryker-mutator.io/docs/) lets me turn the question around. If I deliberately introduce a bug, does any test notice? And the [test oracle problem](https://web.eecs.umich.edu/~weimerw/2021-481F/readings/testoracles.pdf) makes me ask where the expected answer comes from. If the same calculation produces the charge and the amount the test expects, a mistake in that calculation can change both at once.

## What I want to try in this series

I’m using **Verification-Driven Engineering (VDE)** as the working name for an experiment. I want to see whether it’s worth bringing these practices together around a specific decision before writing code. For payments, I’d bring something like this to the team.

> If the provider accepts a charge and we lose the reply, recovering that attempt should still leave us with a single accepted charge. We’ll drop the reply after the test provider records the charge. Then we’ll repeat the operation and inspect the provider’s records. To check that the experiment can catch the bug, we’ll repeat it with a version that generates a fresh identifier on retry.

The result I’m interested in comes before we even run the test. We now have to decide where to store the identity of the attempt **before submitting the first charge**. If we were counting on getting it only from the reply we just lost, we have some design work to do.

I also want to know when to stop investigating. For a change to the wording on the button, I’d be happy to see it in the affected states. For a change to payment recovery, I’d want to see what happens when the reply goes missing. And if the provider changes its policy for recognizing retries, I’d revisit the decision even if our code hadn’t changed.

## A five-minute experiment

Let’s shrink the problem until we can see it without integrating a payment provider. Imagine a store with three notebooks. When the store accepts a reservation, it should take as many notebooks out of available stock as the customer requested. Which order would reveal that the store always subtracts one?

I prepared two versions of the operation in Python and SQLite. In one I deliberately changed the amount subtracted. Both passed the same six tests, including one where two buyers competed for the last item. Every successful reservation deducted a single notebook. Some requests did ask for two, but they were rejected before reaching the subtraction.

<a href="/assets/visuals/vde/en/all-tests-pass-inventory-wrong.svg"><img src="/assets/visuals/vde/en/all-tests-pass-inventory-wrong.svg" width="880" height="510" loading="lazy" alt="With three in stock, both programs leave two after a request for one. Request two and the original leaves one while the faulty version leaves two." style="max-width:100%;height:auto" /></a>

Try ordering all three notebooks. Then ask for four. Notice when a larger input stops being useful for catching this particular bug.

<iframe src="/assets/interactive/vde/index.html?lab=1&amp;lang=en" title="Which order exposes the bug?" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

Reserving two of the three notebooks should leave one available and two committed. I chose those quantities because they’d also catch a variant that emptied the shelf every time. Had I asked for all three, that other variant would have got the answer right by accident.

The [examples repository](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) includes the [files and tests for this article](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/en/vde-01/README.md). Run the commands from `packages/verification-driven-engineering/`.

You’ll need Python 3 with the standard `sqlite3` module. I used Python 3.12.3 and SQLite 3.45.1. Each test creates a temporary database.

```bash
python3 -B mutation.py
python3 -B inventory.py
```

When you run the lab, the seventh test passes on the original and fails on the version that always subtracts one. The difference shows up in the balance. We expected one and found two. That tells us the test can distinguish this particular defect. To find out whether two buyers can reserve the same item, we’ll need a different experiment.

## What would change my mind

If all I have after ten articles is a longer explanation for the same tests I’d have written anyway, I’ll have a hard time defending the time spent. I want to find out which changes benefit from this approach because it reveals a missing decision earlier, rules out a faulty solution or saves us a check that tells us little.

In the next articles we’ll go from a function that batches jobs to a screen receiving replies out of order, virtual machine actions in OpenNebula and retries in an online store. We’ll also come back to AI agents and the question that started these notes. At the end I’ll suggest a way to compare the cost and results with how a team already works.

The next problem we’ll run into is that sometimes even testing every input leaves us guessing. Give a worker instructions to pick up at most three jobs and see what happens when it picks up none.

---

**Testing VDE · 01 of 10**
