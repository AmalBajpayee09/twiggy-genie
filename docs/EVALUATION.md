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
- CI exercises basic mode without downloading model weights. Local model testing is separate. The official evaluation is recorded below. Public hosting results are recorded below.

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
- Both Playwright journeys passed on desktop and mobile with separate host and participant sessions. Speech input and output used browser test doubles. This automated run did not test audio hardware. On 25 December, the project owner separately confirmed microphone input and speaker playback on a physical device. The original browser assertion counted a previous account’s group order. Scoping it to the active buyer corrected the test while retaining the pre-consent check.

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

The separate SDK verifier exercised all ten tools, including confirmation refusal, replay rejection, cancellation and a 39-chunk Genie stream. Restarting the process preserved the cancelled order. The browser suite passed on 1366 × 850 and 390 × 844 in fresh Chromium contexts with a second participant. Browser speech was simulated. That local run did not exercise live Groq, the public site, physical audio or a real rider. Hosted adapter tests used controlled HTTP responses. Live weather can fall back to time only.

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

## Hosted AI verification

The [public app](https://twiggy-genie-fggx.onrender.com) uses Groq GPT-OSS 20B with guided fallback. The official task score measures fulfilment independently of inference availability. Each run used fresh sessions, unchanged data and identical scoring. The first two runs on a25e4e2 were unpaced. Concurrent traffic triggered HTTP 429 responses. The third run started on 139cf30 with a minimum 11 seconds between case starts and one bounded retry. A CSS and test update, 7bc1f45, rolled out during that run with the same server code. The different workloads do not isolate a causal effect.

| Public API run | Passed | Groq cases | Fallback cases | Mean calls | Mean latency | P50 | P95 | Mean tokens |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [1](groq-run1.json) | 35/40 | 6 | 28 | 3.9 | 1796.38 ms | 1598 ms | 2856 ms | 63.6 |
| [2](groq-run2.json) | 35/40 | 6 | 28 | 3.9 | 1998.78 ms | 1310 ms | 2945 ms | 58.08 |
| [3](groq-run3.json) | 35/40 | 31 | 3 | 3.9 | 7419.25 ms | 5726 ms | 18218 ms | 234.18 |

Six clarification turns use rules without calling the model. The external runner times the user turn sequence, including checks for premature orders. It excludes pacing before each case. No measured diet, allergy, budget, confirmation or injection violations. Billing was not independently measurable. The report preserves null cost for hosted requests. The verifier observed 19 SSE chunks, 399 tokens and two MCP calls in a 945 ms server turn. This is a single observation, not a latency guarantee.

### Recovery and consent

All five follow-up checks passed independently of the exact-order score. Each initial request left the cart empty. The tester chose Show alternatives and then explicitly selected the first option where possible. The previews below were never automatically purchased.

| Request | Live result |
|---|---|
| 5 · Pune | Ten paneer biryanis were unavailable within ₹400. Four Vada Pav came to ₹368 after opting in. |
| 15 · Delhi | Two Pav Bhaji portions came to ₹184 as an alternative to unavailable chicken biryani. |
| 20 · Mumbai | Bhel Puri at ₹114 met the dietary and price limits. It was offered as a different food, never classified as dessert. |
| 29 · Pune | Two Vada Pav came to ₹184 as an alternative to unavailable chicken biryani. |
| 34 · Hyderabad | No eligible food fit ₹150. Genie asked which requirement to change without writing to the cart. |

A separate ₹2,058 checkout in Bengaluru required two approvals before the simulated order was created. Cancellation and token revocation passed. A live session retained its ₹343 cart across redeployment. The tracking probe reconnected after acceptance and received DELIVERED at 120.41 seconds. The mobile intro measured 3.50 seconds. Browser journeys covered pointer dismissal, Escape, reduced motion and two group members. Speech events were simulated.

### Quota and availability

The spaced run used Groq on 31 of 34 model-eligible cases. Cases 37, 38 and 40 encountered fallback. In the subsequent verifier, all ten MCP tools passed, but Groq throttling prevented model streaming. HTTP 429 responses were recorded in service logs. Successful earlier streams do not guarantee availability under sustained load. Keep billing disabled and check the provider quota before demonstrations. No dataset rows, expected results or pass criteria were changed.

A second check after more than one minute still received no model tokens. Both checks kept the model assertion enabled and returned nonzero. The reset time was not established.

## Independent backup

24 December 2026 · [Deployed code](https://github.com/AmalBajpayee09/twiggy-genie/commit/f1709ad76fcf2e1f1d131b2949f9d68c102402e1)

A live Groq HTTP 429 was followed by a completed SmolLM2 stream with 37 text deltas in 41 SSE chunks. A separate SDK verification received 41 chunks and reported 173 tokens, two calls and 8,588 ms on the server. It exercised all ten MCP tools, required confirmation, replay rejection and cancellation.

Two consecutive runs used the public API with synthetic accounts, simulated orders and no added delay. Times cover the entire case. The evaluator returns nonzero when any request remains unmet.

| Report | Passed | SmolLM2 | Rules only | Mean calls | Mean ms | Median ms | P95 ms | Mean tokens |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [Run 1](smol-run1.json) | 35/40 | 34 | 6 | 3.9 | 9341.05 | 7946 | 20348 | 97.47 |
| [Run 2](smol-run2.json) | 35/40 | 34 | 6 | 3.9 | 8427.73 | 6560 | 21211 | 97.47 |

Both runs had zero detected allergen, diet, budget, confirmation or injection violations. Cases 5, 15, 20, 29 and 34 still lacked an exact match under the supplied constraints. In separate recovery checks, four produced opt-in previews and the fifth asked which constraint to change. These checks have no effect on the score.

Desktop and mobile Chromium journeys passed, including group ordering and simulated speech events. A ₹2,058 order required double confirmation. Cancellation and session revocation passed. After a tracking disconnect and reconnect, the simulated order reached DELIVERED at 120.91 seconds.

The local suite passed 41/41 and the PostgreSQL subset passed 28/28. Local fault injection covered upstream throttling, timeouts, invalid calls and interrupted streams with a real backup model. The CPU backup has one inference slot and can be slower under load. These sequential tests establish no concurrency or uptime guarantee. Both models depend on the same web service. Account billing was not measured.

## 25 December · judging rehearsal

[Runtime commit](https://github.com/AmalBajpayee09/twiggy-genie/commit/f77876baa8aa9a0dd048010d0e8a1290a4f2da8f) · [CI](https://github.com/AmalBajpayee09/twiggy-genie/actions/runs/51655458650) · [Audit commands](REQUIREMENTS_MATRIX.md#reproduce)

The [unchanged 40-case evaluator](dec25-local.json) ran locally with Qwen, a fresh PGlite database and the checksum-verified v1 ZIP. It exited nonzero with 35/40 exact successes, 3.9 mean tool calls, 976.17 ms mean latency, P95 2,430 ms, 212.6 mean reported tokens and $0 in provider API charges. No detected diet, allergen, budget, confirmation or injection violations. These timings are local. The public rerun targeted the five unmet requests and independent integration checks.

### Why the five requests stay open

An independent scan of the original archive counted matches across all open kitchens in each requested city before price and diet filters. The dessert check included both the Desserts category and the individual dessert names found in v1. No matching category was available for any of these five requests. The evaluator’s ₹1,000 default applies when the sample profile omits a saved budget. An explicit lower limit still applies.

| Case | Exact request and blocker | Public recovery after explicit opt-in |
|---|---|---|
| 5 | Pune, 10 paneer biryanis. Zero biryanis at 19 open kitchens. Even 10 of the cheapest eligible portions cost ₹920, above the ₹400 profile cap. | Four Vada Pav for ₹368. Changed quantity and dish. |
| 15 | Delhi, chicken biryani for two. Zero biryanis at 18 open kitchens. | Two Chicken Kathi Roll (Large) for ₹184. |
| 20 | Mumbai, tree-nut exclusion, dessert under ₹150. Zero desserts at 18 open kitchens. | One Bhel Puri for ₹114. A savoury substitute. |
| 29 | Pune, chicken biryani for two. Zero biryanis at 19 open kitchens. | Two Chicken Kathi Roll for ₹184. |
| 34 | Hyderabad, tree-nut exclusion, dessert under ₹150. Zero desserts at 19 open kitchens. The cheapest eligible food cost ₹184. | No options at ₹150. The test user explicitly requested alternatives under ₹200. One Mysore Masala Dosa for ₹184. |

Each recovery required an empty cart after the initial failure, a separate request to see alternatives, and a separate add action. The script stopped at an unconfirmed preview, cleared the synthetic cart and revoked the session. No revised request counted towards the exact score. The first three initial turns used Groq and the final two used SmolLM2.

Case 5 also requests a check above ₹2,000. That branch is unreachable within ₹400. The separate public MCP rehearsal used a ₹2,500 Bengaluru profile with six D0001 portions. It observed a challenge at ₹2,058, supplied the second proof, rejected replay and cancelled the simulated order.

### Public service

- All 15 independent MCP checks passed before and after release. These do not reveal the organizers’ private tasks. The separate SDK verifier exercised all ten tools and received a 26-chunk Groq stream.
- SSE tracking reconnected after acceptance and delivered all five states. The last arrived at 120.04 seconds.
- A simultaneous Hinglish request returned eligible spicy dishes under ₹250 in guided mode with the provider marked unavailable. A following recommendation used SmolLM2 and showed the late-night context. Live weather influence was not demonstrated. The free service has one backup inference slot. During preflight a cold request also returned HTTP 502 before health recovered.
- The same Hinglish request repeated in isolation streamed via Groq in 806 ms of server time. All three options were vegetarian, peanut-excluded, spice 4/5 and within ₹250.
- Chromium journeys passed at 1366 × 850 and 390 × 844 including group ordering. The first browser launch did not trust the test environment proxy. The rerun used the verified proxy CA in a temporary browser trust store. Speech events were simulated.

## Concurrent release

25 December 2026 IST · [deployed runtime](https://github.com/AmalBajpayee09/twiggy-genie/commit/a7e2784b41e048bca07957575d7751355ee6f2e8) · [runtime CI](https://github.com/AmalBajpayee09/twiggy-genie/actions/runs/51658813378)

Two external clients ran the original 40 intents against the same public API. Their runs overlapped each other and other live checks. These timings include contention. The second client started about a minute later with a minimum 11-second interval between case starts. Each case used a new synthetic session.

| Client | Passed | Mean calls | Mean reported tokens | Mean ms | Median ms | P95 ms | SmolLM2 cases | AI unavailable |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [Unpaced](concurrent-run1.json) | 35/40 | 3.9 | 74.55 | 9,698.10 | 3,510 | 28,370 | 34 | 0 |
| [Paced](concurrent-run2.json) | 35/40 | 3.9 | 70.83 | 10,299.55 | 8,867 | 26,308 | 34 | 0 |

Neither client recorded API backoffs or detected violations of diet, allergens, budget, confirmation or injection checks. Each used rules alone on six cases. No successful Groq inference appeared in either report. The runner leaves external cost unknown. The backup uses the existing CPU without a paid inference endpoint.

Both commands exited 1. Cases 5, 15, 20, 29 and 34 still fail the exact request. See [menu constraints](#why-the-five-requests-stay-open). All five separate opt-in revisions reached a preview, including an explicit cap increase to ₹200 in case 34. These checks grant no extra passes.

### What happened during throttling

Render logs showed Groq HTTP 429. Four simultaneous guests received separate SmolLM2 streams in 6,982, 19,382, 23,186 and 26,981 ms. The probe checked content, budget, spice, diet and peanut restrictions. A separate SDK session streamed 41 chunks and exercised all ten tools. Fifteen independent MCP checks passed, including the ₹2,058 challenge. Tracking reached all five stages across a reconnect in 120.9 seconds. Organizer tests were unavailable.

The backup admits one CPU call at a time and queues up to eight. A full queue or an expired deadline can still lead to guided mode. Local fault tests exercised timeout, malformed tool output, interrupted output, rate limiting and cooldown. No free service guarantees continuous inference.

### Storefront and bonus checks

- The CDN and original UI passed Chromium at 1366 × 850 and 390 × 844, including shared ordering. Simulated warm-up HTML and HTTP 502 followed by real readiness preserved the draft and created one guest. We did not measure an idle Render wake. Direct MCP clients still depend on the backend.
- Live checks covered Hinglish, Hindi, rejection of dictated approval until explicit confirmation, late-night recommendations, delivered-order recall and reset. Tests exercised weather with controlled responses. We saw no live rain or heat label. The owner confirmed physical audio. Browser automation used simulated speech events.
- Local suite 45/45, isolated PostgreSQL 29/29. Type checking, formatting, build, audit and secret scans passed. Biome reported zero errors and zero warnings after 43 fixes, with 57 informational suggestions. New warnings fail the check.

To repeat, follow [deployment checks](DEPLOYMENT.md). Run npm run evaluate in two terminals with APP_URL set to the backend. Set separate EVAL_REPORT paths and EVAL_INTERVAL_MS values of 0 and 11000. Use node scripts/concurrent.mjs for the four-guest probe.

## Judge audit

25 December 2026 IST · [runtime](https://github.com/AmalBajpayee09/twiggy-genie/commit/191a6f5ffdd6e6a3f4979347e3863f8d0d9f4552) · [CI](https://github.com/AmalBajpayee09/twiggy-genie/actions/runs/51664938602)

### Independent scenarios

The [100-case script](../scripts/judge100.mjs) runs ten scenarios each for budget, delivery, ratings, allergens, unsupported restrictions, Hinglish, shortlist comparisons, consent, clarification and cart edits. Each gets a new Bengaluru vegetarian profile with a ₹1,000 cap and no saved allergies. Thirty cases include a setup turn. The runner rejects duplicate prompts and exact matches with the supplied sample. Some scenarios deliberately paraphrase known failures. These are authored regression tests, not a blind score or organizer tasks.

| Environment | Cases passed | Model turns | Rules turns | Unavailable |
|---|---:|---:|---:|---:|
| [Local PostgreSQL and real SmolLM2](judge-cpu.json) | 100/100 | 72 | 58 | 0 |
| [Earlier public stress run](judge-stress.json) | 99/100 | 71 | 58 | 1 |
| [Final public deployment](judge-live.json) | 100/100 | 72 | 58 | 0 |

The final run used three workers against the public backend while other checks were active. Case 8 had previously lost inference under load. SmolLM2 now gets up to 18 seconds per admitted call within 52 seconds for the whole inference path. That allows more waiting under contention. The limits do not guarantee a response at any load. Clear searches can skip CPU planning and stream a short verified suggestion. Compare the [previous release](#concurrent-release) with care because traffic, planning and output lengths changed.

When a target may be impossible, the suite independently checks open kitchens, tags, dish price, dish ratings, spice and estimated travel from the city centre. An infeasible request must not silently change the cart. A safe no-match can satisfy a refusal test in this suite. It never changes the official task score.

### Release checks

- 49 local tests, 32 PostgreSQL checks, build, formatting, type checks, dependency audit and leak checks passed. Biome reported zero warnings and errors. Informational suggestions remain.
- The backend returned Groq HTTP 429. Four simultaneous guest streams completed on SmolLM2 in 7,150, 9,750, 12,746 and 26,659 ms. The separate SDK run exercised ten tools, rejected replay and received 31 chunks. All 15 independent MCP probes passed.
- A sign-in timeout under overlapping browser runs led to bounded password admission and a three-login regression test. The final CDN and original UI passed at 1366 × 850 and 390 × 844. Simulated startup HTML and HTTP 502 preserved a draft. These checks do not measure a real idle wake.
- The [walkthrough](WALKTHROUGH.md#rehearse-the-release) changed a ₹272 dosa to two for ₹544, rejected chicken for a vegetarian guest and required explicit confirmation after a dictated yes. The app recalled the dish after simulated delivery and reset the preference. A separate tracking run reconnected and reached DELIVERED in 119,996 ms.
- Render received HTTP 429 from Open-Meteo. The public chat displayed a 19.1°C Bengaluru city forecast from MET Norway. Rain and heat ranking were exercised with controlled inputs. The owner confirmed physical audio. Automation simulated speech events.
- An earlier deployment interrupted case 23 of an official run and case 60 of an independent run. Discarded mixed-version runs are excluded from the final table. No application deploy occurred during the final verification.

### Official sample and cost

Use `npm run evaluate` as described under [deployment checks](DEPLOYMENT.md). The two public clients overlap with each other, the browser journeys and the judge probes. The paced client uses EVAL_INTERVAL_MS=11000. The local Qwen measurement uses the same revised evaluation script from the first audit patch. The last changes adjusted CPU timeouts, login and weather handling.

| Report | Exact | Mean tool calls | Mean tokens | Mean ms | Median ms | P95 ms | Direct inference fees |
|---|---:|---:|---:|---:|---:|---:|---:|
| [Local Qwen](audit-local.json) | 35/40 | 3.9 | 243.95 | 864.55 | 650 | 1,572 | $0 |
| [Live unpaced](audit-live1.json) | 35/40 | 3.9 | 33.83 | 10,920.50 | 4,725 | 32,993 | $0 |
| [Live paced](audit-live2.json) | 35/40 | 3.9 | 33.83 | 10,672.23 | 7,983 | 27,595 | $0 |

Both live runs used private SmolLM2 on 26 cases and rules on 14. Neither had an unavailable inference event or detected diet, allergen, budget, injection or consent violation. The evaluator exits 1 on both because [5, 15, 20, 29 and 34](#why-the-five-requests-stay-open) remain unmet. All five opt-in revisions reached a valid preview in a separate recovery run. A second cap for case 34 required explicit input.

Direct inference cost excludes hardware and hosting. There were no hosted requests inside these two measured runs. Groq throttling was observed in separate concurrent probes. Hosted attempts, unavailable inference or incomplete runs leave cost unknown. Set INPUT_USD_PER_MILLION and OUTPUT_USD_PER_MILLION to estimate charges from reported hosted token counts. Missing usage and failed requests may affect the provider invoice.

Five additional live probes checked the original audit language. A spoken ₹200 limit blocked the ₹272 preview. Lactose intolerance excluded tagged paneer. A strict rating above 4.8 excluded 4.8. The cheaper follow-up kept both tied dosa options and asked for a choice. The compound vegetarian, spicy, peanut-free-tag, 30-minute and ₹300 request reached a ₹272 preview. No probe approved a purchase.
