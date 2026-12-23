---
title: 'System Design: a practical guide to building systems'
published: 2026-12-10
locale: en
translationKey: system-design-practical-foundations
slug: system-design-practical-foundations
draft: true
description: 'Learn system design through a URL shortener, from requirements and capacity to data, caching, queues, failures, and observability.'
author: 'Luis Ramírez Calle'
tags: ['system-design', 'architecture', 'distributed-systems', 'scalability', 'backend']
---

You are asked to design an application like YouTube, WhatsApp, or an online store. Drawing servers, a cache, and a queue is easy. Until you know what the system must do and what happens when something fails, the drawing does not explain why it would work.

Many **system design** problems share questions. Where does data live? How much traffic should we expect? What happens when a request is repeated? Can we return a slightly stale response? The answers depend on the product, but learning to ask these questions helps with very different systems.

We will follow requests through a URL shortener. We will start small and add components as needs appear. The goal is to give you a foundation for reading architectures and beginning your own designs.

## What system design involves

System design is the process of deciding how parts work together to satisfy requirements. It includes the application, data, network, and operations, as well as deciding what does not need to be built yet.

A useful design explains what users can do, the guarantees each operation needs, where information travels and is stored, how failures are handled, and how the team will measure whether the system meets its goals. These questions are useful in interviews and in production, where assumptions also need to be tested through implementation and measurement.

## The problem: a URL shortener

A person submits a long URL and receives a short link. When someone opens it, the application redirects them to the destination. We also want to count visits, although the counter may update with a small delay.

For this exercise, user accounts, editable links, and advertising campaigns are outside the scope. There are two main operations. Creating a link validates a URL, generates a unique code, and stores the mapping. Redirecting looks up the code and returns an HTTP redirect.

We assume confirmed links must not be lost, while a visitor does not need to wait for statistics to update. The link mapping is on the critical path of a redirect; the counter can be handled separately.

```text
Create:     long URL → store mapping → return short link
Redirect:   code     → find destination → redirect
Statistics: visit    → record event → update counter
```

## Start with the simplest path

The first version has three parts: a browser, an API, and a relational database. The browser sends requests to the API, which reads or writes the database.

<a href="/assets/visuals/system-design/en/camino-sencillo.svg"><img src="/assets/visuals/system-design/en/camino-sencillo.svg" alt="Two horizontal lanes across browser, API, and database with UNIQUE(code). Top: POST /links, INSERT, COMMIT, and 201 Created; bottom: GET /r/sol7, SELECT by code, and 302 redirect." width="900" height="460" loading="lazy" style="width:100%;height:auto" /></a>

[Open the scalable SVG](/assets/visuals/system-design/en/camino-sencillo.svg).

<iframe src="/assets/interactive/system-design/en/simple-path.html" title="Animated diagram showing link creation and redirection" loading="lazy" width="100%" height="600" style="border:1px solid #3b4261;border-radius:14px;background:#141622;max-width:100%"></iframe>

[Open the interactive diagram](/assets/interactive/system-design/en/simple-path.html).

The database stores the short code, destination URL, and creation date. A unique constraint prevents two confirmed links from sharing the same code, even when requests arrive concurrently. The application still needs a code-generation strategy and a response to collisions. Checking whether a code exists and inserting it later leaves a race between those two actions.

The redirect response includes the destination and an HTTP status. A temporary `302` may be appropriate when we want flexibility. Permanent redirects can be cached longer depending on client behavior and configuration.

One service and one database are possible points of failure. They are also a comprehensible starting point from which to identify what must improve.

### API contract and data model

Functional requirements describe what the application does. Non-functional requirements describe conditions such as latency and tolerable data loss. Creation and redirection are functions. Keeping confirmed links available after a failure is a guarantee to design and verify.

| Operation | Request | Example response |
| --- | --- | --- |
| Create | `POST /links` with `{"destination":"https://example.org/guide"}` | `201 Created` with the code and short URL after commit |
| Redirect | `GET /r/sol7` | `302 Found` with a `Location` header |
| Find a missing code | `GET /r/other` | `404 Not Found` once the authoritative source confirms absence |

The API contract must also define repeated creation requests. Independent requests may legitimately create different codes for the same destination. The database enforces uniqueness of the short code. If an idempotency key is used, its record needs a scope, request fingerprint, and result. Reusing the key with a different destination should produce a conflict under the chosen contract.

The links table is the source of truth for redirects. A daily counter is a derived view of retained events. Their lifetimes and correctness requirements differ.

## Estimate capacity before choosing technology

Assume **one million requests per day**. A day has 86,400 seconds, giving approximately 11.57 requests per second on average. If peak traffic is assumed to be five times the average, the estimate becomes **57.87 requests per second**. Five is an illustrative assumption. An existing service should use observed traffic.

If 90% are reads, the peak has about 52.08 reads and 5.79 writes per second. If a cache serves 80% of reads, approximately 10.42 reads per second reach the database, alongside 5.79 writes. This assumes one database query per cache miss and one operation per write, excluding retries, invalidations, and multiple queries per request.

<iframe src="/assets/interactive/system-design/en/index.html" title="Interactive traffic and database read calculator" loading="lazy" width="100%" height="840" style="border:1px solid #3b4261;border-radius:14px;background:#141622;max-width:100%"></iframe>

[Open the calculator](/assets/interactive/system-design/en/index.html).

This is an estimate, not a load test. It does not determine server count or predict latency. Measure query cost, response sizes, key distribution, and behavior under load and failure.

The same reasoning applies to storage. At 100,000 new links per day and an assumed 500 bytes per record, logical data grows by about 50 MB daily. Indexes, replicas, backups, and storage formats add overhead that needs separate measurement.

## From a name to a server: DNS, TLS, and balancing

**DNS** resolves a domain name into information needed to find the service. Cached answers may avoid a new lookup. With **HTTPS**, the browser uses **TLS** to protect communication and verify the server's presented identity. TLS can terminate at an entry component or continue to internal services, depending on deployment.

A **load balancer** distributes requests among instances and can stop routing to unhealthy ones. This helps distribute work and replace failed instances. The database, the entry point itself, and an entire region still need their own availability strategy.

A **stateless** service does not depend on session state held only in one instance's memory, allowing another instance to handle a request. The system still has state, including the link mappings stored elsewhere.

<a href="/assets/visuals/system-design/en/arquitectura.svg"><img src="/assets/visuals/system-design/en/arquitectura.svg" alt="Zoned architecture: edge with DNS, TLS, and load balancer; synchronous critical path with stateless API, cache, and database; asynchronous path with outbox, event queue, worker, and counters." width="960" height="580" loading="lazy" style="width:100%;height:auto" /></a>

[Enlarge the architecture diagram](/assets/visuals/system-design/en/arquitectura.svg).

This is one possible evolution as requirements grow. It omits availability zones, permissions, network boundaries, and recovery details. A line to a queue does not by itself ensure an event cannot be lost.

### Follow the messages

Start with a cache hit, then switch to a miss to see when the primary database is queried. The other scenarios show a delayed replica, a lost response, and duplicate delivery. Each is a simplified model of the example.

<iframe src="/assets/interactive/system-design/en/flow.html" title="Interactive cache, replica, lost response, and duplicate delivery flows" loading="lazy" width="100%" height="730" style="border:1px solid #3b4261;border-radius:14px;background:#141622;max-width:100%"></iframe>

[Open the flow explorer](/assets/interactive/system-design/en/flow.html).

## Latency and throughput answer different questions

**Latency** is the time an operation takes. **Throughput** is the amount of work completed per unit of time. A service can handle many requests per second while some users wait too long.

Averages hide the slow end of a distribution. The **p95** is a threshold below which approximately 95% of observed requests finish, while **p99** focuses on the slowest portion. Also measure errors. Averaging the p99 values of individual servers does not generally produce the global p99. [Google SRE monitoring guidance](https://sre.google/workbook/monitoring/).

An illustrative objective could be that 99% of valid redirects finish in under 300 ms over four weeks. Define where measurement occurs, which requests count, and how errors are handled before treating that as a commitment.

<a href="/assets/visuals/system-design/en/latencia-percentiles.svg"><img src="/assets/visuals/system-design/en/latencia-percentiles.svg" alt="Right-skewed latency distribution of 100 redirects showing p50 at 28 ms, mean at 42 ms, p95 at 180 ms, SLO at 300 ms, and p99 at 360 ms, contrasted with throughput." width="960" height="440" loading="lazy" style="width:100%;height:auto" /></a>

[Enlarge latency and percentiles chart (SVG)](/assets/visuals/system-design/en/latencia-percentiles.svg).

## Databases: model, index, and scale

A table with `code` and `destination` is enough to start. A unique index on `code` helps look up destinations and enforce uniqueness. Indexes occupy space and add work to writes, so choose them for actual queries.

**Vertical scaling** gives a machine more resources. **Horizontal scaling** adds instances and distributes work or data. The latter introduces coordination, network communication, and additional failure modes.

<a href="/assets/visuals/system-design/en/escalado-vertical.svg"><img src="/assets/visuals/system-design/en/escalado-vertical.svg" alt="Comparison between a 2 vCPU / 4 GB RAM server and a scaled-up 16 vCPU / 64 GB RAM server with strengths and limits." width="900" height="360" loading="lazy" style="width:100%;height:auto" /></a>

[Enlarge vertical scaling](/assets/visuals/system-design/en/escalado-vertical.svg).

<a href="/assets/visuals/system-design/en/escalado-horizontal.svg"><img src="/assets/visuals/system-design/en/escalado-horizontal.svg" alt="A load balancer distributes requests across healthy API #1 and API #2 while draining unhealthy API #3." width="900" height="380" loading="lazy" style="width:100%;height:auto" /></a>

[Enlarge horizontal scaling](/assets/visuals/system-design/en/escalado-horizontal.svg).

A **replica** maintains a copy of data. Asynchronous replicas can lag. A link may have been created on the primary while a read from a replica still reports it missing. A service can temporarily route reads to the primary or verify an absence there, depending on its required guarantee.

<a href="/assets/visuals/system-design/en/replicacion.svg"><img src="/assets/visuals/system-design/en/replicacion.svg" alt="API sends writes to primary and reads to two replicas updated via an asynchronous WAL stream that can lag." width="900" height="380" loading="lazy" style="width:100%;height:auto" /></a>

[Enlarge replication](/assets/visuals/system-design/en/replicacion.svg).

**Sharding** distributes data across nodes, perhaps by link code. It can address a measured limit, but complicates cross-partition queries, rebalancing, and hot keys.

<a href="/assets/visuals/system-design/en/sharding.svg"><img src="/assets/visuals/system-design/en/sharding.svg" alt="A hash router distributes keys across three shards and shows how a viral key overloads Shard 3." width="900" height="390" loading="lazy" style="width:100%;height:auto" /></a>

[Enlarge sharding](/assets/visuals/system-design/en/sharding.svg).

SQL versus NoSQL is a question about access patterns, relationships, guarantees, and operations. A relational database is a reasonable starting point for a unique code-to-destination mapping. Other models can fit different constraints.

### Consistency and availability during a partition

**Read-your-writes** means relevant reads by a client can see its confirmed changes. Reading from the primary after creation or checking an absent replica result against it are possible approaches. The latter adds primary load and depends on its availability.

<a href="/assets/visuals/system-design/en/replica-retrasada.svg"><img src="/assets/visuals/system-design/en/replica-retrasada.svg" alt="Sequence diagram: primary commits sol7, async replication is in flight, lagging replica reports missing, and API falls back to primary before returning 302." width="920" height="500" loading="lazy" style="width:100%;height:auto" /></a>

[Enlarge the delayed replica flow](/assets/visuals/system-design/en/replica-retrasada.svg).

**Eventual consistency** allows copies to differ temporarily and converge under the system's conditions after changes stop. **Linearizability** requires operations to appear as if each occurred at a single instant while respecting the real-time order of non-overlapping operations.

The **CAP theorem** describes a limit during a network partition. If nodes cannot communicate, a distributed system cannot guarantee both a response to every request reaching a non-failed node and a linearizable view of shared data. For example, a replica might serve acceptably stale redirects while rejecting writes it cannot coordinate. [Gilbert and Lynch's formulation](https://groups.csail.mit.edu/tds/papers/Gilbert/Brewer2.pdf).

Replication, failover, and backups solve different problems. A replica can copy an accidental deletion. Failover decides who takes over writes and how to avoid two active primaries. Recovery to an earlier state requires backups or a recoverable log and tested restoration. **RPO** describes tolerable data loss in time; **RTO** describes the target recovery duration. [PostgreSQL standby documentation](https://www.postgresql.org/docs/current/warm-standby.html).

## Caches and CDNs manage copies

A cache stores a temporary copy. With **cache-aside**, the API first checks the cache. A hit returns the available value. On a miss, the API reads the database and may populate the cache.

A cache introduces freshness decisions. A TTL, invalidation on writes, and versioning have different limits. Concurrent reads can even repopulate stale data if coordination is insufficient. [Cache-aside guidance](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside).

<a href="/assets/visuals/system-design/en/lectura-cache.svg"><img src="/assets/visuals/system-design/en/lectura-cache.svg" alt="Two cache-aside lanes: on a hit the API returns 302 without querying primary; on a miss it queries primary, populates cache with TTL, and returns 302." width="920" height="500" loading="lazy" style="width:100%;height:auto" /></a>

[Enlarge cache flow](/assets/visuals/system-design/en/lectura-cache.svg).

When a popular key expires, many concurrent requests may attempt to rebuild it, causing a **cache stampede** against the database. Coordinating one refresh per key or temporarily serving a stale copy can help when the product permits it. Measure behavior with a cold cache as well as a warm one.

A **CDN** brings copies of content closer to users, particularly useful for frequently downloaded files and images. It still needs appropriate privacy, authorization, and invalidation rules. For a revocable short link, serving an outdated destination can be more consequential than displaying a stale counter.

## Queues move work off the critical path

If every redirect waits for a statistics write, that dependency adds latency. The service can record an event and let a worker update the counter later.

A message queue decouples production and consumption temporarily. If events arrive faster than they are processed for long enough, the queue grows and delay increases. A **transactional outbox** can store a change and a pending event in the same local transaction, then publish the event later. Consumers still need to handle duplicates where the delivery contract permits them.

For an approximate counter, losing a small number of visits during a failure might be acceptable. An invoice or order can require different guarantees.

### Pending work has a cost

With 150 events arriving each second and capacity for 100, 50 accumulate per second. Starting empty, 3,000 remain after a minute if both rates stay constant. Queue depth counts waiting messages. The age of the oldest message helps assess whether processing delay remains acceptable.

<iframe src="/assets/interactive/system-design/en/queue.html" title="Interactive queue growth over 60 seconds" loading="lazy" width="100%" height="690" style="border:1px solid #3b4261;border-radius:14px;background:#141622;max-width:100%"></iframe>

[Open the queue model](/assets/interactive/system-design/en/queue.html).

With **at-least-once delivery**, a message can be delivered again. Suppose a consumer commits a counter increment but its acknowledgment is lost. Recording the processed event ID and the increment in the same transaction allows a duplicate to be recognized without incrementing again.

<a href="/assets/visuals/system-design/en/entrega-duplicada.svg"><img src="/assets/visuals/system-design/en/entrega-duplicada.svg" alt="Sequence diagram: worker commits V1 and counter increment, ACK is lost, queue redelivers V1, and UNIQUE(event_id) avoids double counting." width="920" height="500" loading="lazy" style="width:100%;height:auto" /></a>

[Enlarge duplicate delivery](/assets/visuals/system-design/en/entrega-duplicada.svg).

A **dead-letter queue** can hold messages that exhaust their attempts. Decide who investigates and when replay is safe. When messages have ordering dependencies, decide whether a failure blocks later work for the affected resource.

## Timeouts, retries, and idempotency

A **timeout** stops waiting indefinitely, but it does not prove a remote operation failed. The server might have committed a write and lost the response.

<a href="/assets/visuals/system-design/en/retardo-reintento.svg"><img src="/assets/visuals/system-design/en/retardo-reintento.svg" alt="Sequence diagram: client sends a creation request with key K, service commits it, response is lost, and retry with the same key K replays the original link." width="960" height="480" loading="lazy" style="width:100%;height:auto" /></a>

[Enlarge the retry flow](/assets/visuals/system-design/en/retardo-reintento.svg).

A retry can help with transient failures, but it can also increase load or repeat an effect. An **idempotency key** can identify one intent if the service stores it, associates it with the request, and returns the appropriate prior result according to a defined contract.

Retries need limits and a total deadline. **Backoff** and **jitter** can spread retry attempts over time. A **circuit breaker** can temporarily stop calls to a failing dependency and later allow recovery checks. A **rate limit** and **backpressure** help decide whether excess work waits within a limit, is rejected, or is reduced. [AWS guidance on timeouts and retries](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/).

## Security and observability

A public shortener can direct people to malicious sites. Define destination policies, abuse reporting, revocation, and creation limits. If the service visits URLs to create previews, it must also protect against unauthorized requests to internal addresses.

Observability combines signals. **Metrics** describe request volume, errors, latency, cache hits, and message age. **Logs** record events with appropriate context and data protection. **Traces** show an operation's path across components when context propagation is configured.

An **SLI** is a measure, such as the proportion of valid redirects that succeed. An **SLO** sets a target for that measure over a time window. An **SLA** is a formal agreement with defined terms.

At 99.9% availability over 30 days, the remaining 0.1% corresponds to about **43.2 minutes**. That is a time conversion, not a complete SLI definition. For a request-based SLO, the number of failed requests matters, not just outage duration.

<a href="/assets/visuals/system-design/en/observabilidad-slo.svg"><img src="/assets/visuals/system-design/en/observabilidad-slo.svg" alt="A GET /r/sol7 request emits aggregated metrics, redacted logs, and per-hop traces, alongside a 99.9% 30-day SLO with a 43.2-minute error budget." width="960" height="430" loading="lazy" style="width:100%;height:auto" /></a>

[Enlarge observability and SLO diagram (SVG)](/assets/visuals/system-design/en/observabilidad-slo.svg).

### Test the design

A load test should use a representative mix of reads and writes. Include a very popular key, a cold cache, and an instance failure. Compare latency percentiles, errors, connection-pool pressure, and queue saturation.

A progressive rollout exposes a change to part of the traffic and uses those signals to decide whether to expand. During schema migration, preserve compatibility between old and new application versions. Rolling back code can be difficult if the old version cannot read data written by the new one. [Google SRE on cascading failures](https://sre.google/sre-book/addressing-cascading-failures/).

## The same questions apply to other products

| Product | Question | Possible consequence |
| --- | --- | --- |
| Chat | Must messages stay ordered and reach users after reconnection? | Persistent connections, storage, and delivery rules may matter. |
| Store | Can two buyers reserve the final item? | The read and write need coordination; a cache alone cannot enforce the invariant. |
| Video | Must large files be processed and distributed in multiple formats? | Object storage, asynchronous processing, and a CDN may help. |
| Short links | Can a redirect use a slightly stale destination? | The answer shapes caching and revocation. |

Start with the requirement, then evaluate an option and its cost and failure behavior.

## Practice with any system

1. Clarify the scope and identify two or three operations.
2. Decide which data cannot be lost and what may arrive late.
3. Estimate traffic, peaks, and storage, recording assumptions.
4. Draw the main read and write paths.
5. Find limits, popular keys, and slow dependencies.
6. Add components for a reason and explain their costs.
7. Follow a timeout, failure, or duplicate through the system.
8. Define the measurements and tests tied to the requirements.

As an exercise, design a shared task list. Can two people edit the same task simultaneously? What should each person see immediately after saving? Answer those questions before choosing a database or cache.

For further reading, see [Zachary Huang's system design overview](https://www.youtube.com/watch?v=AhPWujejHCs), [freeCodeCamp's system design concepts course](https://www.youtube.com/watch?v=F2FmTdLtb_4), and the [Google SRE books](https://sre.google/books/).
