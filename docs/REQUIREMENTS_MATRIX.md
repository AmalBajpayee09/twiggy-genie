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

## 25 December 2026 · judging review

The submitted checklist totals 100 core points plus up to 30 bonus points. These are weights, not predicted marks. The organizers run 15 private MCP tasks. The following checks are independent rehearsals.

| Area | Evidence and remaining risk |
|---|---|
| Auth and data model · 10 | Public evaluation token, account isolation, separate cart and order ownership, revocation tests. Only use synthetic accounts. |
| Commerce · 15 | Closed kitchens, city, profile, ETA and price limits are checked in code. The simulator derives five states from the database clock. Delivery distances are estimates. |
| MCP · 20 | Public Streamable HTTP endpoint, typed schemas, SDK and Inspector evidence. Check proof ownership, cart edits, expiry, retry and challenge handling. Organizer results remain unknown. |
| Agent · 20 | Multi-turn edits, ambiguity, refusal and consent tests. Five exact menu requests still fail. See the independent feasibility and recovery checks below. |
| Guardrails · 15 | Server enforces tagged allergens, diet and total. Restaurant descriptions stay outside model inputs. Tags cannot establish kitchen cross-contact safety. |
| Evaluation · 10 | [Local 40-case report](audit-local.json) and [overlapping public runs](EVALUATION.md#judge-audit). The brief requires at least 25 end-to-end cases and transparent metrics. No published pass threshold appears in the supplied PDF. |
| Engineering · 10 | Public repository created 22 December IST, deployment, CI, README, architecture and AI log. Free hosts may sleep. Verify readiness before the demo. |
| Good-to-have | Streamed tool trace, resettable history-based preferences and reconnectable SSE order updates. |
| Bonus · up to 30 | Group ordering, Hinglish, voice controls and time/weather ranking. The owner confirmed the physical microphone and speaker. CI simulates speech events. Weather falls back to time and preferences if unavailable. |

### Reproduce

With Node 24, dependencies installed and the official ZIP available, run the following from the root. The public checks create temporary sessions and simulated orders. The recovery probe deliberately revises the original request only after checking for an empty cart.

```powershell
Remove-Item Env:APP_URL -ErrorAction SilentlyContinue
npm run judge
node scripts/recovery.mjs
$env:APP_URL = 'https://twiggy-genie-fggx.onrender.com'
node scripts/concurrent.mjs
node scripts/judging.mjs
node scripts/recovery.mjs
npm run verify
node scripts/rehearse.mjs
```

### Submission checklist

[Official rules](https://acciojob.com/aiopen/rules) require individual submission by 26 December at 11:59 PM IST. Keep the demo up through 31 January. The owner must complete the single 15–20 minute camera and microphone walkthrough after submission. Review [the demo](WALKTHROUGH.md), [AI use](AI_USAGE_LOG.md) and the five failures first. Confirm portal eligibility and receipt. This repository does not submit anything.

Repo [AmalBajpayee09/twiggy-genie](https://github.com/AmalBajpayee09/twiggy-genie) · [Live link](https://twiggy-genie-amal09.onrender.com)

Suggested three lines for the owner to review

1. Twiggy Genie turns English, Hindi and Hinglish requests into simulated food orders through ten authenticated MCP tools.
2. The server checks diet, allergens, budget and checkout consent, including a second approval above ₹2,000.
3. The app streams replies and delivery updates, supports shared carts and offers alternatives when a menu cannot fulfil the exact request.
