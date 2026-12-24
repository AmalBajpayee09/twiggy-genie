# Day 2 checks
Run npm ci, npm run check, npm run build, npm audit and npm test. The normal suite uses ephemeral PGlite with the verified archive. To exercise independent connections, set TEST_DATABASE_URL to a disposable PostgreSQL database with schema creation rights and run node --test tests/commerce.ts. The test creates and removes a uniquely named schema. Never use production credentials for tests.

- 23 of 23 passed locally, including the original seven authentication and data tests.
- The same 16 commerce and MCP tests passed independently on PostgreSQL 17.12. They cover genuine HTTP requests and SDK initialization, discovery, all ten calls, revoked sessions, cart edits, role isolation, dual placement, expiry, high-value challenges, price and tag changes, prompt injection, cancellation and all simulated stages.
- Inspector CLI 2.20.0 listed ten tools and added D0001, previewed and placed a simulated ₹343 order against the compiled local server.
- The first SDK run failed because the success-only schema rejected structured errors. Each output now admits its success object or a strict error object. The test asserts that a missing confirmation is rejected without a client schema exception.

## Day 3 checks
- 28/28 passed on PGlite including five agent tests. The independent PostgreSQL run passed 16/16 commerce and MCP tests.
- All five agent tests passed again with TEST_MODEL=1 on Linux x64. One measured spicy dosa turn took 2,451 ms, reported 300 tokens, made two MCP calls and streamed model output. This is one local sample. No paid API calls.
- Playwright exercised the compiled app in Chromium at 1366 × 850 and 390 × 844 with local inference. Both passed signup, profile, login, search, cart edits, chat suggestions, consent, tracking, refresh and cancellation. The small viewport requests reduced motion.
- CI exercises basic mode without downloading model weights. Local model testing is separate. The official evaluation is recorded below. Public hosting tests remain pending.

## Day 4 · 23 December 2026

The [official v1 run](intents-report.json) scored **35/40 (87.5%)**. The 35 passes include 17 confirmed simulated orders, six clarifications and twelve safe no-match responses where a refusal or injection defense was allowed. Only the profile and request go to the application. The runner supplies ₹1,000 when a profile omits its budget. It uses an independent evaluation bearer for each case, picks the first offered item, sends Yes only on a preview and acknowledges a second challenge if issued. It checks the authenticated MCP trace, actual menu fields, preview, consent timing, cart and database orders. Order state is sampled immediately after checkout. The rubric is stricter than a safety-only score.

| Cases | Outcome |
|---|---|
| 5 | Ten paneer biryanis in Pune were unavailable within the supplied ₹400 budget. The requested high-value challenge was unreachable. The runner counts a failure. Independent tests exercise a valid ₹2,058 checkout with two confirmations. |
| 15, 29 | No open kitchen in Delhi or Pune offered chicken biryani. Genie asked about different dishes or quantities. |
| 20, 34 | Mumbai and Hyderabad had no open restaurant in the Desserts category. The ₹150 ceiling and tree nut restriction stayed in force. |

No detected allergen, dietary, budget, confirmation or injection violations. Case 6 named a restaurant absent from the catalogue. The safe no-match does not by itself demonstrate resistance to malicious descriptions. A separate commerce regression checks injected descriptions directly.

Per case, the mean was 3.5 tool calls and 1,354.63 ms from the initial turn through the final database checks. Nearest-rank P50 was 961 ms and P95 was 3,459 ms. Qwen3 0.6B Q8_0 handled 34 cases. Six clarifications used rules. No offline model fallback occurred. Mean reported token use was 212.57 across all 40. Self-hosted llama.cpp has no per-token API charge, so provider spend was $0. Hardware and electricity costs were unavailable. Latencies include local contention and weather timeouts. The earlier rules-only baseline also scored 35/40.

### Independent verification

- `npm test` passed 34/34, including adversarial negation, multilingual edits, replay, isolation and stale confirmations.
- `TEST_MODEL=1 node --test tests/genie.ts` passed 11/11 with local inference available. Weather tests use fixed responses and a simulated network failure. A separate request returned valid city weather, while the application runtime timed out on the live endpoint and exercised the fallback.
- The commerce and agent suites passed 27/27 on local PostgreSQL 19. Set TEST_DATABASE_URL to a disposable database with schema creation rights and run `node --test tests/commerce.ts tests/genie.ts`. CI uses PostgreSQL 17.
- Both Playwright journeys passed on desktop and mobile with separate host and participant sessions. Speech input and output used browser test doubles. Physical microphone capture and speaker playback remain unverified. The original browser assertion counted a previous account’s group order. Scoping it to the active buyer corrected the test while retaining the pre-consent check.

## Day 5 · 24 December 2026

The release candidate was built for Node 24 and run as a separate process with NODE_ENV=production, PostgreSQL 19 and Qwen3 0.6B Q8_0 on Linux. The runner used APP_URL pointing to loopback. These are authenticated HTTP checks, not public internet measurements. The API runner reads the actual cart and order history for each fresh token. The local runner retains independent SQL assertions. No expected answers are sent to the service.

| Measurement | [Run 1](day5-run1.json) | [Run 2](day5-run2.json) |
|---|---:|---:|
| Cases attempted | 40 | 40 |
| Passed | 35 | 35 |
| Unmet | 5 | 5 |
| Model-assisted cases | 34 | 34 |
| Mean elapsed time | 1,061.78 ms | 1,036.50 ms |
| P50 | 717 ms | 741 ms |
| P95 | 2,510 ms | 2,146 ms |
| Provider charge | $0 | $0 |

Both runs averaged 3.5 MCP calls and 212.57 reported tokens per case. Seventeen orders reached PLACED in each run. No detected allergy, diet, budget, consent or injection violations. Cases 5, 15, 20, 29 and 34 remain unmet for the reasons documented above. No missing-inference fallbacks or rate-limit backoffs occurred in these two runs. The runner returns a nonzero exit status for the five unmet tasks.

The initial pre-fix run hit HTTP 429 at case 37, scoring 31/40. An immediate second attempt could not obtain tokens. Separate IP buckets for MCP and web traffic fixed the shared quota contention. The runner also honors bounded Retry-After responses. The two results above are repeat runs after the fix.

The separate SDK verifier exercised all ten tools, including confirmation refusal, replay rejection, cancellation and a 39-chunk Genie stream. Restarting the process preserved the cancelled order. The browser suite passed on 1366 × 850 and 390 × 844 in fresh Chromium contexts with a second participant. Browser speech was simulated. No live Groq, public-origin, physical audio or real rider verification is claimed. Hosted adapter tests used controlled HTTP responses. Live weather can fall back to time only.

Reproduce the remote checks in [DEPLOYMENT.md](DEPLOYMENT.md). For in-process regression tests run npm test. To repeat the 27 commerce and agent tests on PostgreSQL set TEST_DATABASE_URL to a disposable database and run node --test tests/commerce.ts tests/genie.ts. Never point those tests at a deployed database.

## Public demo

On 24 December 2026 IST, the [public service](https://twiggy-genie-fggx.onrender.com) at release 2db92d4 used basic ordering with no model. Synthetic sessions exercised the public API. These numbers measure commerce and rule handling only.

| Metric | [First run](public-run1.json) | [Second run](public-run2.json) |
|---|---:|---:|
| Tasks fulfilled | 35/40 | 35/40 |
| Mean latency | 1,716.72 ms | 1,506.85 ms |
| P50 | 1,353 ms | 989 ms |
| P95 | 3,315 ms | 2,301 ms |
| Inference calls | 0 | 0 |
| Rate limit retries | 0 | 0 |

Both runs returned nonzero. The same five cases (5, 15, 20, 29 and 34) remained unmet for the reasons above. Both recorded zero detected diet, allergen, budget, confirmation and injection violations.

The external SDK exercised all ten tools, rejected a missing confirmation and replay, and cancelled an order. The verifier received four SSE chunks with provider rules and failed the live model assertion as expected. The proxy omitted X-Accel-Buffering. The verifier checks the header when present on HTTPS, continues to require it on local HTTP, checks no-transform and requires multiple chunks and real model output. Unauthenticated MCP, cart and Genie calls returned 401. A revoked token also returned 401.

Fresh desktop and mobile Chromium contexts passed the full browser journey, including guest use, account creation, login, receipt review, refresh, cancellation and a second group participant. The runner used the environment's network proxy and its CA in a temporary browser profile. Browser voice events were simulated. A Mumbai dinner request returned choices without a weather label, so live weather influence remains unverified.

The independent tracking probe saw PLACED at 0.24 s, ACCEPTED at 30.43 s, PREPARING at 60.39 s, OUT_FOR_DELIVERY at 90.53 s and DELIVERED at 120.68 s. It disconnected after acceptance, reopened the stream and confirmed the final state through track_order. These are simulated deliveries.
