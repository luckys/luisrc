---
id: VDE-04
title: "Which actions should a user interface offer? An OpenNebula example"
published: 2026-12-23T12:04:00Z
locale: en
translationKey: vde-04
slug: testing-ui-actions-opennebula
draft: true
status: draft
description: "An empty menu passes a permission test. Explore 48 cases and trace a virtual machine action from Sunstone to the server."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: Designing Software We Can Verify"
tags: [vde, software-engineering, frontend, opennebula, javascript]
---

A virtual machine is waiting for the scheduler to choose where to run it. Before it starts, you need to put it on hold to review the configuration. You open the actions menu and the option has disappeared.

The component test loops over every button on screen and verifies that you’re allowed to use it. It passes even when the menu is completely empty.

I want to separate two questions in this review. Can the user see an action that shouldn’t appear? Can an action they need be missing? It’s easy to write a good test for the first question and overlook the second.

For this **VDE** experiment I used the public OpenNebula 7.4 source as a reference. We’ll trace an action from the interface to the server and build a small example you can run without installing a cloud. We’ll deliberately introduce the empty menu into our example to test our criterion.

## What the screen needs to know before offering an action

A **virtual machine** (VM) is a software-defined computer using resources from a physical machine. When we request a VM in a cloud, the system must choose a host and prepare the resources. We might want to keep it from starting while it waits.

Two states in [OpenNebula’s VM lifecycle](https://docs.opennebula.io/7.4/product/operation_references/configuration_references/vm_states/) matter here. A machine in `PENDING` awaits scheduling. A machine in `HOLD` is being held back. The `hold` action puts it on hold and `release` makes it eligible for scheduling again. Once released, it still has work to do before we can connect to it.

Sunstone is the web interface users work with to manage those machines, among other resources. The FireEdge source tree contains code that prepares the view’s actions. To understand a decision I’d follow the data from selection to execution.

1. Which machines are selected and what do we know about their states?
2. Does the operation make sense for that state and hypervisor, the software managing the VMs?
3. Is it enabled in this view and should this user see it?
4. When the request reaches the server, can the operation still run?

<a href="/assets/visuals/vde/en/testing-ui-actions-opennebula.svg"><img src="/assets/visuals/vde/en/testing-ui-actions-opennebula.svg" width="880" height="510" loading="lazy" alt="The view chooses actions based on a snapshot. The server evaluates the request against current state. The view must reconcile the reply." style="max-width:100%;height:auto" /></a>

The last two questions matter even if everything works perfectly. Someone else may put the machine on hold while your menu is open. By the time you click, you’re asking to hold a machine that’s already on hold.

## Following one action through the source

The links point to OpenNebula revision `a6bd64d` so you can retrace the path as the project evolves.

Start with the [action definitions](https://github.com/OpenNebula/one/blob/a6bd64d67792c353cc5f51ec808226f507775863/src/fireedge/src/modules/resources/VirtualMachine/Actions/definitions.js#L326) and find `hold` and `release`. Deciding which action to display and constructing a request with the selected machine’s ID are separate steps. A test might verify the button text and miss that the user is about to modify a different VM.

Next open [`isVmAvailableAction`](https://github.com/OpenNebula/one/blob/a6bd64d67792c353cc5f51ec808226f507775863/src/fireedge/src/modules/models/VirtualMachine/general.js#L393). It takes a machine or a collection and uses `every` to evaluate the selection. It consults [state tables by hypervisor](https://github.com/OpenNebula/one/blob/a6bd64d67792c353cc5f51ec808226f507775863/src/fireedge/src/modules/constants/vm.js#L712). For a machine in `ACTIVE`, `LCM_STATE` may also matter because it describes the lifecycle phase in more detail.

Two empty lists have different meanings here. The selector explicitly handles an allowed-state list of length zero. An empty selection of machines affects how `every` behaves. To determine whether the latter can result in a visible action, we’d have to inspect the caller too. That line alone doesn’t establish a Sunstone bug.

On the server, [`DispatchManager::hold` and `DispatchManager::release`](https://github.com/OpenNebula/one/blob/a6bd64d67792c353cc5f51ec808226f507775863/src/dm/DispatchManagerActions.cc#L506) consider the state again. Releasing the machine recalculates automatic requirements. Even the error path deserves attention because it may update the object. A test demanding that every field remain untouched after any error could impose a rule the system never promised.

## The check that accepts an empty screen

Let’s reduce the problem to one machine, two actions, and three states. The third, `UNKNOWN`, represents information our example can’t interpret yet. We’ll hide both actions in that case. The view receives a list of previously computed permissions and a list of enabled actions. This is a teaching policy.

Here’s the selector from `actions.mjs`.

```javascript
function visible({ state, permitted, enabled }) {
  const candidates = []
  if (state === 'PENDING') candidates.push('hold')
  if (state === 'HOLD') candidates.push('release')
  return candidates.filter(action => permitted.includes(action) && enabled.includes(action))
}
```

Suppose `required` contains the expected actions and `actual` contains the program’s output. The expression `actual.every(action => required.includes(action))` checks that each visible action is allowed. When `actual` is empty, [`every` returns true](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/every). It hasn’t found a single element contradicting the condition. Logicians call this **vacuous truth**.

To check completeness we must also go in the opposite direction. Every expected action must appear among the visible ones. What if a composition bug adds the same button twice? Both checks still return true. To catch that third fault we compare the list length with the size of a set built from it.

<iframe src="/assets/interactive/vde/index.html?lab=4&amp;lang=en" title="Explore VM permissions" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

## When it’s worth enumerating every combination

Two actions give us four possible permission lists. Allow neither, only hold, only release, or both. We have four more possibilities for view configuration and three states. That gives us `3 × 4 × 4 = 48` combinations.

We could write a few examples covering common behavior. Here enumeration costs little and makes us decide what should happen when someone enables an action in the view but the user lacks permission.

The [examples repository](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) includes the [files and tests for this article](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/en/vde-04/README.md). Run the commands from `packages/verification-driven-engineering/`.

All you need for this lab is Node.js.

```bash
node actions.mjs
```

<div class="overflow-x-auto" role="region" aria-label="Table 1 · Explore VM permissions" tabindex="0">

| Selector variant | Cases with an extra action | Cases with a missing action |
|---|---|---|
| Example implementation | 0 | 0 |
| Always return an empty list | 0 | 8 |
| Ignore permissions | 8 | 0 |

</div>

We can explain the eight without running anything. In `PENDING` two permission lists contain `hold` and two view configurations enable it. That’s four cases where it should appear. In `HOLD` there are four more for `release`. One defect can produce eight discrepancies. Counting them as eight independent bugs would inflate the result.

The lab gets its expectations from a separately written table. In the row `-h-h` the columns represent neither action enabled, hold only, release only, and both. The letter marks the columns where `hold` should appear. This lets us review the policy independently of the function under test. If we’ve misunderstood a permission, the same misconception could still be present in both places.

## Frontend lab · An action disappears while you use it

VM 42 starts in `PENDING`. With permission checked, look for **Hold** using the keyboard. The faulty selector hides the button even in that case. Apply the fix. Revoke and restore permission to check that the action disappears and becomes available again.

<iframe src="/assets/interactive/vde/frontend.html?case=actions&amp;lang=en" title="Permissions, state, and keyboard focus" loading="lazy" width="100%" height="625" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

Now press **Hold in another session**. The simulated service moves to `HOLD` while the screen keeps its earlier snapshot. Activate **Hold** with Enter. The service rejects the request, the interface shows the current state, and focus returns to the permission control. Simply removing the focused button could leave a keyboard user without a clear place to continue.

Reset and repeat without using the other session. The VM ends up in `HOLD` both times. You need to observe the response to distinguish an accepted transition from a view recovering after rejection. This test runs against a local teaching component.

Follow the [component handlers](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/verification-driven-engineering/frontend.js) and the [browser assertions](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/verification-driven-engineering/frontend.test.mjs) side by side. With Chromium installed through Playwright, run the exercise from the lab directory.

```bash
node --test --test-name-pattern=actions frontend.test.mjs
```

## What I’d check before proposing a real change

I’d start with an integration test that controls the completion order of two reads. One returns a VM in `PENDING`, the other the same machine in `HOLD`. I’d finish the second read first. I’d need to find out what information this path provides for identifying outdated responses. The [revision contract from the previous article](/en/posts/requirements-verifiable-contracts) is one design to compare with the available API.

Then I’d locate the action by its accessible name and activate it with the keyboard. I’d check which ID gets sent. Finally I’d change server state between the read and the click. The reply should help the user understand what happened and regain a consistent view. Server authorization needs its own tests even when the UI hides the action.

The local lab covers a reduced selector and a simulated component. Testing the full path would require an OpenNebula development environment.

Try extending the example to two selected VMs, one pending and one on hold. Would you hide the operation, disable it with an explanation, or apply it to part of the selection? Write down what the user will see and how many requests they can generate. Then try an empty selection. You’ve found two product decisions that `every` can’t make for you.

---

**Testing VDE · 04 of 10**

Previous · [How to turn a vague requirement into a verifiable contract](/en/posts/requirements-verifiable-contracts)

Next · [Two customers buy the last item and stock never goes negative](/en/posts/concurrent-inventory-last-item)
