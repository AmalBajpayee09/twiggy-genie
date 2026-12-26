# 22 December 2026 IST
[Rules](https://acciojob.com/aiopen/rules) give 21 Dec unlock and 26 Dec 23:59 IST submission. Preserve availability through 31 Jan 2027. Five working dates remain including today.

- 0f07583 covers the data and CI foundation. 3aed62e covers auth and HTTP tests.
- Clean npm ci, check, build, health check, 7/7 local tests and npm audit (zero reported vulnerabilities). Both uploaded and fetched archives matched. Local embedded PostgreSQL only.
- Day 1 published at 50573ac with passing GitHub Actions. No public deployment or external client test yet. No scheduled jobs.
- Day 2 scope started early at the user’s request on 22 December IST. See below.
- 24 Dec: Genie, UI, trace, preference memory and SSE. 25 Dec: bonus features and full evaluations. 26 Dec: deploy, verify externally, submit and prepare walkthrough.

## Day 2 scope · 22 Dec IST
Local commits e33ba68 and 305daf2 cover commerce and the second database test run. GitHub commits e4d7be1 and 6d27fea have matching trees. See docs/EVALUATION.md for the verified local results. The MCP endpoint is ready to run locally. Remote hosting and production proxy behavior are unverified.

## Day 3 scope · 22 Dec IST
Implemented local Qwen search and streaming, multi-turn ordering over authenticated MCP, interactive 3D scenes, profile and cart controls, live simulated order updates and resettable preferences. See EVALUATION.md for repeatable checks. Next up are the official 40 intents, bonus features and deployment verification. Plan separate capacity for inference when hosting. No unattended execution scheduled.

## Day 4 scope · 23 Dec IST
Voice controls, common Hindi and Hinglish inputs, group ordering, contextual ranking and all 40 official evaluations are implemented. Five cases remain unmet. See EVALUATION.md. Public hosting, remote MCP checks, physical audio testing and deployed re-evaluation were pending at this stage. No paid services provisioned.

## Day 5 scope · 24 Dec IST

Release code 539e848 adds the production entry point, Render Blueprint, optional hosted inference, quota fix and remote checks. The repository was verified public. Its main history before this release covered 22 and 23 December IST. The work packages were requested early. This release adds 24 December. Five distinct competition commit dates are not established.

- Local checks passed for 38 software tests, 27 PostgreSQL tests, the compiled build, dependency audit, local secret scan and both browser sizes. Lint reported 39 nonblocking CSS warnings.
- A separate SDK process invoked all ten MCP tools on loopback. The service retained order history after restarting. Both 40-case reports are linked from EVALUATION.md.

### Public deployment · 24 December IST

- Deployed 2db92d4 from main to [Render](https://twiggy-genie-fggx.onrender.com) and a dedicated Neon Free PostgreSQL 17 project, both in Singapore. Verified 120 restaurants and 3,000 dishes. Manual deployments only.
- External MCP 10/10, guest and authenticated browser flows at both sizes, session revocation and group checkout passed. Two live runs each scored 35/40. See [reports](EVALUATION.md#public-demo).
- Basic mode is active. No hosted model key was provided. The inference check failed. No competition submission or continuous uptime claim.

### Next session

1. Configure a free-only Groq key and GENIE_MODEL=groq in Render, then redeploy. Confirm provider quotas and rerun all public checks in DEPLOYMENT.md.
2. Review the five unmet cases, check live weather, test real microphone and speaker, perform independent review and practice the walkthrough.
3. Confirm eligibility, hosting through 31 January 2027 and submission details with the owner. No automated commits or scheduled background work are configured.

### Cinematic release candidate

The first visit per tab plays a 3.5 second opening. Skip, Escape, reduced motion and invitation links avoid waiting. A failed search clears old suggestions and can offer a separate search under the existing price, diet, allergen and timing constraints. Neither a price limit nor the requested quantity is silently raised. The original task remains unmet when only a substitute is possible. Recheck public streaming and both official runs after deployment.

### Hosted model and public checks

- c8753e3 deployed the cinematic UI and unavailable-meal recovery. The first Groq probe failed. a25e4e2 changed to GPT-OSS 20B. 139cf30 added bounded retry and optional evaluation spacing.
- 40 software tests passed. The 28 commerce and Genie cases passed on disposable PostgreSQL. The live SDK confirmed all ten tools and real streamed model output. A ₹2,058 simulated order required a second confirmation. The tracking test reconnected and saw all five stages. Desktop and mobile passed in private contexts with simulated speech.
- All five unavailable requests passed separate recovery checks. They still fail exact fulfilment. No shared account credentials, real payments or competition submission.

### 24 December IST · live release 7bc1f45

The live skip and Escape tests passed with the stationary control. The public evaluation scored 35/40 on all three runs. The paced run used Groq in 31 cases and fell back in cases 37, 38 and 40. Six clarification cases needed no inference. After the run the MCP checks passed, but provider throttling prevented another model stream. Before judging, check the account's remaining free quota and rerun npm run verify. See EVALUATION.md for the raw results. Review eligibility and the five unmet requests with the owner. Physical speech and independent human review were pending at this stage.

### Independent fallback

- The Groq adapter now routes throttled, missing-key, invalid-plan and interrupted requests to a private CPU model. Local PostgreSQL checks passed 28/28. The real backup generated multiple deltas during simulated failures, including continuation after a partial sentence. The original intent criteria are unchanged.
- Deployed f1709ad and observed a real Groq throttle complete on SmolLM2. Browser, SDK, recovery and tracking checks passed. Both public runs scored 35/40 with 34 backup cases each. See EVALUATION.md for the five remaining menu constraints and CPU latency. Physical voice and independent review were pending at this stage.

### 25 December IST · README
The README follows a ₹272 dosa from discovery through simulated delivery. Local guest captures cover four screens at each viewport. The illustrated walkthrough is separate from the public benchmark. No runtime changes.

The revised README replaces the separate still panels with one 22.5-second desktop-to-mobile recording and a moving explanation of the order flow. The original eight screenshots remain available. The edited demo uses separate guest sessions.

### Judging review
The local Qwen run in dec25-local.json scored 35/40 with no detected violations in the five tracked categories. A separate open-menu scan found no exact category matches for the five failures. Alternatives now favour requested ingredients within the affordable count. If a reduced total cannot buy anything, the follow-up requires a user-specified new budget and retains the existing cart ceiling. Rehearse with scripts/judging.mjs and scripts/recovery.mjs. Keep the original evaluator independent.

Runtime f77876b deployed on the free service. The new recovery checks passed 5/5 on the public endpoint. The public SDK, 15 independent MCP checks, browser journeys and tracking passed. See EVALUATION.md for limitations and REQUIREMENTS_MATRIX.md for remaining owner tasks.

### 25 December IST · concurrent inference and startup

Local checks passed 45/45, with 29/29 commerce and agent checks on disposable PostgreSQL. Four simultaneous independent guest sessions streamed using the CPU backup. The browser recovered from a simulated HTML warmup response followed by a 502 while retaining the draft and creating one session. The owner confirmed physical microphone and speaker operation. Biome reports zero warnings. A CDN build is available via node scripts/web.mjs --cdn.

## 25 December IST · public retest

[Both live clients](EVALUATION.md#concurrent-release) finished at 35/40 with zero unavailable cases. Four concurrent streams, five revised previews, the SDK, independent MCP rehearsal, reconnect and both browser sizes passed. The [CDN](https://twiggy-genie-amal09.onrender.com) is the preferred demo. The API and MCP URLs are unchanged.

## 25 December IST · conversational audit

[Release results](EVALUATION.md#judge-audit) cover 100 independent scenarios, two public 40-case runs, five opt-in recoveries and a separate walkthrough. Both Render services ran 191a6f5. Public regression coverage reached 100/100 after a prior 99/100 stress result. The original five infeasible tasks remain open. Both live browsers passed on desktop and mobile, and the MET Norway fallback appeared during an Open-Meteo rate limit.

## 25 December IST · illustrated README

The README follows a ₹272 order through the MCP architecture, confirmation and simulated delivery. The desktop and mobile SVG diagrams share the commerce path. Local Chromium checks at 390 and 1280 pixels verified source selection, frame changes and still alternatives. This documentation change leaves app behavior and benchmark results unchanged.

## 25 December IST · menu photos

The owner spotted repeated cuisine covers on different dishes. Discovery now uses the first matching dish in the filtered menu. Genie and menu cards use the same name-based lookup. The catalogue test checks every entry for missing or shared artwork across different dishes. Serving sizes of one recipe can share a photo. These are illustrations, not restaurant-supplied photos.

## 25 December IST · README menu refresh

Replayed the ₹272 guest flow at 1320 × 848 and 390 × 844 with Guided action. Updated the gallery and added Discover links. The original SmolLM2 loop keeps its dialogue and timing with refreshed food imagery. No application changes.

## 26 December IST · voice documentation

The owner reconfirmed microphone and speaker operation on their device. The voice demo now explains permissions and optional read-aloud, with live desktop and mobile screenshots. The first two local browser journeys timed out clicking Skip intro before reaching the voice tests. Isolated simulated dictation and read-aloud checks passed at 1366 and 390 pixels with reduced motion. No runtime code changed.

## 26 December IST · intro dismissal

The original mobile test found Skip intro, but the 3.5-second timer detached it during Playwright's click checks. The hero now waits for the opening to finish before loading its WebGL scene. Login, logout and session expiry keep the tab's intro flag while clearing account data. The original cloche, fade, timing and reduced-motion rules are unchanged.

The manual tests pause the page clock so automatic dismissal cannot pass a broken button. They exercise touch, mouse and Escape. The full desktop journey retains the normal clock, and the mobile journey uses reduced motion. The suite checks that account changes do not replay the intro.
