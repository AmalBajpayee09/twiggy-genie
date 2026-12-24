# Round 2 traceability
|Area|Points|Delivery and proof|Target IST|
|---|---:|---|---|
|M1 identity|10|Signup, sessions, profile, evaluation token, DB isolation tests|22 Dec|
|M2 commerce|15|Filtered discovery, distance ETA, cart, restartable simulator, cancellation tests|23 Dec|
|M3 MCP|20|Ten typed tools, Inspector and client, replay and concurrency tests|23 Dec|
|M4 agent|20|Shared MCP pipeline, edit, clarify, preview, explicit consent transcripts|24 Dec|
|M5 safety|15|Diet matrix, allergens, totals, high value challenge, untrusted data tests|23–25 Dec|
|M6 evals|10|All 40 cases, latency, cost, calls, failures and violations|25–26 Dec|
|Engineering|10|CI, deployment, reproducible setup, walkthrough and AI log|22–26 Dec|
|G1–3|—|Streaming trace, resettable memory, reconnectable tracking|24 Dec|
|Bonus|+30 pool|Speech, Hinglish, shared links and context tests|25 Dec|

### Release evidence · 24 December IST

M1–M5 have local integration tests, including a separate HTTP MCP client, live model streaming and multi-user consent checks. M6 ran all 40 official cases twice on the loopback service with 35 passes per run. Language, groups, browser speech controls and context have independent tests. The public Groq deployment passed all ten external MCP tool calls and streamed validated output. Quota limits caused fallback during burst testing. A human walkthrough and independent review are outstanding. See [evaluation](EVALUATION.md), [deployment](DEPLOYMENT.md) and [walkthrough](WALKTHROUGH.md).
