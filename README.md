[![Twiggy Genie • India AI Open • Conversational ordering](docs/story/titles.svg)](https://twiggy-genie-amal09.onrender.com)

<p align="center"><strong>“Spicy dosa under ₹400.”</strong>　One message in Bengaluru. Three choices. Dinner for ₹272.</p>

<a href="https://twiggy-genie-amal09.onrender.com">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/story/choice1320.jpg">
    <img width="100%" src="docs/story/dinner.webp" alt="A guest types Spicy dosa under ₹400 on desktop. Genie streams three suggestions. On mobile the guest chooses a Mysore Masala Dosa, confirms ₹272 and follows the simulated order to Delivered.">
  </picture>
</a>

<p align="center">
  <a href="https://twiggy-genie-amal09.onrender.com"><strong>Order as a guest ↗</strong></a>　 · 　<a href="docs/story/dinner.webp">Watch the loop</a>　 · 　<a href="#run-locally">Run locally</a>　 · 　<a href="docs/EVALUATION.md#judge-audit">Test results</a>
</p>

**Your turn.** Try “Bhai, kuch spicy ₹250 ke andar.” Genie checks the menu against your preferences and budget. Change your mind before you confirm, or invite friends to share a cart. Start typing while the free server wakes. The storefront keeps your draft until the API is ready, which can take about a minute. All purchases and deliveries are simulated.

<details>
<summary>Full-size screens and recording notes</summary>

| View | Ask | Choose | Confirm | Track |
|---|---|---|---|---|
| Desktop | [Home](docs/story/home1320.jpg) | [Results](docs/story/choice1320.jpg) | [Receipt](docs/story/bill1320.jpg) | [Route](docs/story/route1320.jpg) |
| Mobile | [Home](docs/story/home390.jpg) | [Results](docs/story/choice390.jpg) | [Receipt](docs/story/bill390.jpg) | [Route](docs/story/route390.jpg) |

The 22.5-second edit joins two separate Chromium guest sessions on the local app with SmolLM2. We accelerated the simulator and added captions and tap indicators. The street illustrates order status. There is no rider GPS.

</details>

![Genie reads the request, MCP tools check the cart and menu, checkout waits for consent, then five delivery stages stream to the screen.](docs/story/trace.svg)

**“Actually, make that two.”** With a ₹900 limit the receipt changes to ₹544. Give Genie a ₹200 limit instead and it stops before adding the ₹272 dosa. Ask for “the cheaper one” after a shortlist and it compares those dishes. A tie gets a question.

**Why does Genie pause at ₹272?** Adding a dish only creates a preview. The server checks the latest receipt when you say yes. Change the cart and you’ll need to review it again. Orders above ₹2,000 require a second confirmation.

[Architecture](ARCHITECTURE.md)　·　[10 MCP tools](docs/MCP_TOOLS.md)　·　[Agent and fallback](docs/GENIE.md)　·　[Walkthrough](docs/WALKTHROUGH.md)　·　[CI](https://github.com/AmalBajpayee09/twiggy-genie/actions)

<details>
<summary><strong>Judge audit · 100/100 independent scenarios · 35/40 supplied requests</strong></summary>

**25 December 2026 IST.** Three workers ran 100 independently written scenarios on the public API. All passed across 130 chat turns, including 72 SmolLM2 turns and 58 rule-based turns. The suite covers spoken limits, allergens, ETA, ratings, Hinglish, consent and cart context. The organizers’ private tests remain unknown.

| Supplied sample | Exact success | Mean calls | Mean latency | P95 | Inference fees |
|---|---:|---:|---:|---:|---:|
| [Public run 1](docs/audit-live1.json) | 35/40 | 3.9 | 10.92 s | 32.99 s | $0 |
| [Public run 2](docs/audit-live2.json) | 35/40 | 3.9 | 10.67 s | 27.60 s | $0 |

The two public runs overlapped. Neither detected a diet, allergen, budget, consent or injection violation. Neither recorded unavailable inference. CPU inference has no external API fee. Hosting and hardware are excluded. Four simultaneous guests received streams in 7–27 seconds during Groq throttling. Free hosting can still delay responses.

**Why five misses?** The menu or budget blocked the original requests. All five reached previews after explicit revisions. They stay outside the exact score. [See each constraint](docs/EVALUATION.md#why-the-five-requests-stay-open).

Local tests passed 49/49 and the PostgreSQL subset passed 32/32. Both public interfaces passed desktop and mobile journeys. The SDK exercised all ten MCP tools. All 15 independent MCP checks passed.

[Full audit and prior failures](docs/EVALUATION.md#judge-audit)　·　[100 scenarios](scripts/judge100.mjs)　·　[Live report](docs/judge-live.json)　·　[Local Qwen](docs/audit-local.json)　·　[Rehearse](docs/WALKTHROUGH.md#rehearse-the-release)

</details>

## Run locally

<details>
<summary><strong>Node 24 setup and test commands</strong></summary>

Use Node 24 and run from the project root. If you received a ZIP with history.bundle, restore history with `git clone history.bundle twiggy-genie` and work in the cloned directory.

```sh
npm ci
npm run seed
npm run check
npm test
npm run judge
npm run build
npm start
```

The seed and tests fetch the official ZIP and verify its SHA-256. For offline data access on Windows PowerShell, set `$env:DATASET_ZIP='C:\data\1797832421911-twiggy_genie_v1.zip'` before running them. No dataset files are redistributed. Run seed with the local server stopped. It creates schema objects and upserts the catalogue in one transaction. Use a fresh database for schema changes until migrations are added.

Local PGlite persists in .local/pg. PORT defaults to 4174. Export DATABASE_URL for external PostgreSQL. Production requires this variable. Environment files are examples only and are never loaded automatically.

Open http://127.0.0.1:4174/ and check the guest profile before ordering. It begins in Bengaluru with vegetarian dishes, no allergens declared and a ₹700 budget. A signed-in account has its own cart. Rerun the seed after upgrading to add the conversations table.

</details>

## Developer and judging guide

<details>
<summary><strong>Public endpoints and model failover</strong></summary>

| Interface | Public URL |
|---|---|
| Guest storefront | https://twiggy-genie-amal09.onrender.com |
| Backend (APP_URL) and original UI | https://twiggy-genie-fggx.onrender.com |
| Evaluation session | POST `https://twiggy-genie-fggx.onrender.com/api/eval/token` |
| Streamable HTTP MCP | POST `https://twiggy-genie-fggx.onrender.com/mcp` |
| Chat events | POST `https://twiggy-genie-fggx.onrender.com/api/genie` |
| Tracking events | GET `https://twiggy-genie-fggx.onrender.com/api/live` |

For the PowerShell example in the evaluation section, set `$root = 'https://twiggy-genie-fggx.onrender.com/api'` and use the public MCP URL with the returned bearer. No dashboard access or shared credentials are needed.

## Judging and inference

Look at the provider label next to a reply. **Groq · GPT-OSS** is the primary model. **Server · SmolLM2** runs privately on the same host with no second API key. Guided actions such as approving an existing receipt deliberately bypass inference. A basic-mode label means neither model completed the request. The backup has less language capacity than GPT-OSS and shares CPU with the application. Quota exhaustion at Groq alone does not require a redeploy. Cold starts, resource pressure or external outages can still interrupt service.

For a streamed smoke test, build the repo, set APP_URL to the backend origin and run `npm run verify`. It requires a working model, multiple chunks and the complete commerce workflow. See [backup setup and failure tests](docs/DEPLOYMENT.md#private-model-backup).

</details>

<details>
<summary><strong>Local AI and browser tests</strong></summary>

## Reproduce the judge checks

Run `npm run judge` with APP_URL unset for an isolated run without model calls. For live checks, set APP_URL to the backend, JUDGE_REPORT to a new JSON path and JUDGE_CONCURRENCY to 1–4. The public suite creates synthetic sessions and stops before purchase. Run `node scripts/rehearse.mjs` for a separate simulated order, live recommendations and preference recall after delivery. Allow at least two minutes.

## Enable the local AI
Keep `npm run model` running in a second terminal on the server machine. First use downloads Qwen3 0.6B Q8_0 (about 610 MiB) and llama.cpp b13599 into .local/llm, verifies both hashes and starts inference on 127.0.0.1 port 8491. The launcher needs tar and supports Linux x64, Windows x64 and Apple Silicon. Set LLAMA_SERVER_BIN to use your own compatible executable. Only Linux x64 was tested. No hosted API key is required.

Try “suggest a spicy dosa for dinner”, “add the first”, “make it two”, then “swap the dosa for something less spicy”. Review the new total and address. Only confirm the current preview if you want a simulated order. Open Orders to follow it or cancel while eligible. The animated route illustrates server status and uses no rider GPS.

Local Genie uses Qwen for constrained search tool selection and streamed descriptions of verified results. Server rules handle quantities, constraints, edits and checkout. Unavailable inference or GENIE_MODEL=off enables basic ordering with a narrower vocabulary. Check allergy tags and profile settings before confirming. Complex language may need rephrasing.

For desktop and mobile browser tests, build first, run `npx playwright install chromium` or set CHROME_BIN to a Chrome executable, then run `npm run browser`. To require real inference during the agent suite, run the model, set TEST_MODEL=1 and run `node --test tests/genie.ts`.

</details>

<details>
<summary><strong>Evaluation tokens, authentication and MCP setup</strong></summary>

## Verify evaluation access in PowerShell
```powershell
$root = 'http://127.0.0.1:4174/api'
$body = @{diet='veg'; allergens=@('peanut'); city='Bengaluru'; budget=500} | ConvertTo-Json
$session = Invoke-RestMethod "$root/eval/token" -Method Post -ContentType 'application/json' -Body $body
$headers = @{Authorization="Bearer $($session.token)"}
Invoke-RestMethod "$root/profile" -Headers $headers
# After testing, revoke the session with the command below
# Invoke-RestMethod "$root/auth/logout" -Method Post -Headers $headers
```

POST /api/eval/token returns only a token. Supported diets are veg, jain, eggetarian and nonveg. A positive integer budget in rupees, city and allergen array are required. A fresh evaluator uses a deterministic city centre and estimated=true.

POST /api/auth/signup takes the following shape. Replace the sample password locally.
```json
{"email":"demo@example.invalid","password":"choose a unique passphrase","profile":{"name":"Demo","address":"Demo address","city":"Bengaluru","lat":12.97,"lng":77.59,"diet":"veg","allergens":["peanut"],"budget":500}}
```
POST /api/auth/login takes email and password. Both return a token. GET /api/profile reads the caller. PUT /api/profile replaces the profile object directly, optionally including cuisine and spice. POST /api/auth/logout revokes the presented session.

## Connect an MCP client
Run the setup above and issue a fresh evaluation token. Keep the session active until the test finishes. Select Streamable HTTP at `http://127.0.0.1:4174/mcp` and add `Authorization: Bearer <token>`. Use the same header for POST /api/commerce/{tool_name}. Rerun npm run seed when upgrading from Day 1. The server requires the orders table.

In PowerShell run these commands **before logout**, on a trusted development machine. The CLI header can be visible in local process listings. Use only temporary evaluation tokens.

```powershell
$mcp = 'http://127.0.0.1:4174/mcp'
$auth = "Authorization: Bearer $($session.token)"
npx -y @modelcontextprotocol/inspector@2.20.0 --cli $mcp --transport http --header $auth --method tools/list
npx -y @modelcontextprotocol/inspector@2.20.0 --cli $mcp --transport http --header $auth --method tools/call --tool-name get_menu --tool-arg restaurant_id=R001
```

See [all ten tools and consent flow](docs/MCP_TOOLS.md). An explicit request can tighten the saved budget. Raising it requires an authenticated profile edit. Orders over ₹2,000 need a second confirmation.

</details>

<details>
<summary><strong>Guest access, motion controls, voice and group orders</strong></summary>

## Try the four bonus features

Ask by voice in Hinglish, review the transcript and listen to the reply. Ask “Recommend something” to see suggestions for the current meal period, with weather adjustments during rain or heat when data is available. Share a Group link so a friend can add their own dish before the host confirms.

The owner verified a physical microphone and speaker. Browser tests simulate speech events. A new site may ask for microphone permission again.

## The first visit

The cloche opens in 3.5 seconds. Skip the introduction with Escape or Skip intro. It plays once per tab and is bypassed for reduced motion and invitation links. Pause the 3D garnish with the control beside the biryani. Scroll past the cuisine rail to jump to search, menus or delivery tracking.

If the menu cannot meet a request, Genie may offer a different dish or a smaller quantity. Select Show alternatives to inspect the options. Adding a suggestion still requires a separate action and a receipt review. If no safe item fits, Genie asks what to change.

## Deployment and guest access

The app uses React, Three.js, Express, the TypeScript MCP SDK and PostgreSQL. A static CDN serves the storefront. The original backend serves a second copy, readiness at /health, evaluation at /api/eval/token and authenticated tools at /mcp. Guest sessions are separate on each origin. Keep a group on the same link. Startup retries readiness checks and never resubmits checkout. The [Render blueprint](render.yaml) requires a persistent database and a server-side Groq key. See [deployment and release checks](docs/DEPLOYMENT.md) for environment variables, local Qwen hosting and remote evaluation. The public service uses Neon PostgreSQL in Singapore. The current release has GENIE_MODEL=groq and bundles its own CPU backup.

Use Guest for an isolated demo without a shared password. For login testing, create a synthetic account through Sign in → New here? Create an account. Use a unique address such as `demo-<random-number>@example.invalid`, a generated passphrase of 12 or more characters and synthetic profile details. Sign out and back in using those same details. Never reuse a personal password. Guest carts and signed-in carts are separate.

## Voice, recommendations and group orders

After upgrading, stop the app, rerun `npm run seed`, build and restart. Use the microphone button in a secure context (localhost or HTTPS), choose English or Hindi and tap Record. Check the editable transcript before sending. Dictated confirmations require a separate button press. Read replies is optional. Speech support depends on the browser and OS. Browser speech services may process audio remotely. Use the keyboard when unavailable. Examples include “Bhai kuch spicy khana suggest kar 250 ke andar”, “पहला जोड़ो” and “Do kar de, lekin peanut bilkul nahi hona chahiye”. Language support covers common food terms and phrasings. Complex sentences may need clarification.

General suggestions rank eligible items using Indian meal periods, previous orders, ETA and city-level conditions from [Open-Meteo](https://open-meteo.com/). If Open-Meteo is unavailable, the server summarizes the current hourly [MET Norway forecast](https://api.met.no/weatherapi/locationforecast/2.0/documentation) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The chat waits up to 1.5 seconds for city context, then uses the meal period and preferences. A later reading can still populate the cache. Set WEATHER=off to disable external weather calls. No account identifiers or delivery addresses go to the weather provider.

Open Group, choose a name and budget and copy the invitation to another session. For local testing use a separate incognito window on the same machine. A localhost link needs a reachable deployment to work on other devices. Invitations expire after 30 minutes. Up to 12 people share one kitchen, with combined restrictions on all items. Each member edits only their selections. The host reviews and confirms the simulated order and tracks it in Orders. Closing the group panel does not remove contributions.

</details>

<details>
<summary><strong>Reproduce the local benchmark</strong></summary>

## Historical local evaluation · 23 December 2026

With APP_URL unset, run `npm run model` and then `npm run evaluate` in a second terminal. The runner uses a fresh in-memory database, writes intents-report.json and exits nonzero for unmet tasks or missing inference. EVAL_REPORT overrides the path. Keep the checked-in measurement separate from new runs.

**35/40 passed (87.5%).** Five requests could not be fulfilled as specified. No detected diet, allergen, budget, confirmation or injection violations. Per case, the run averaged 3.5 tool calls, 1,354.63 ms and 212.57 reported tokens. Median latency was 961 ms and P95 was 3,459 ms. Local inference incurred $0 in provider API charges. See the [method and failures](docs/EVALUATION.md) and [machine-readable report](docs/intents-report.json).

</details>

[Security](docs/SECURITY.md)　·　[AI usage](docs/AI_USAGE_LOG.md)　·　[Requirements matrix](docs/REQUIREMENTS_MATRIX.md)　·　[Build journal](docs/PROGRESS.md)
