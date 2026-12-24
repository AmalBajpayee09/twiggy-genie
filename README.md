# Twiggy Genie
India AI Open · AI Engineer Build. Search compatible dishes, edit a cart, preview a simulated purchase and track or cancel an order through the same authenticated REST and MCP service. The React client streams Genie replies and simulated order progress. The public demo uses GPT-OSS 20B on Groq with a private SmolLM2 backup. Guided ordering remains available if both models fail. No real payments or deliveries.

## Live demo

[Open Twiggy Genie](https://twiggy-genie-fggx.onrender.com) · [API health](https://twiggy-genie-fggx.onrender.com/health) · [Live tests](docs/EVALUATION.md#independent-backup)

Choose Guest, ask for “spicy dosa under ₹400”, select a dish and review the total before confirming. Refresh and open Orders to resume tracking. The free service can take a minute to wake up.

| Interface | Public URL |
|---|---|
| Frontend and backend | https://twiggy-genie-fggx.onrender.com |
| Evaluation session | POST `https://twiggy-genie-fggx.onrender.com/api/eval/token` |
| Streamable HTTP MCP | POST `https://twiggy-genie-fggx.onrender.com/mcp` |
| Chat events | POST `https://twiggy-genie-fggx.onrender.com/api/genie` |
| Tracking events | GET `https://twiggy-genie-fggx.onrender.com/api/live` |

For the hosted example below, set `$root = 'https://twiggy-genie-fggx.onrender.com/api'` and use the public MCP URL with the returned bearer. No dashboard access or shared credentials are needed.

## Judging and inference

Look at the provider label next to a reply. **Groq · GPT-OSS** is the primary model. **Server · SmolLM2** runs privately on the same host with no second API key. Guided actions such as approving an existing receipt deliberately bypass inference. A basic-mode label means neither model completed the request. The backup has less language capacity than GPT-OSS and shares CPU with the application. Quota exhaustion at Groq alone does not require a redeploy. Cold starts, resource pressure or external outages can still interrupt service.

For a streamed smoke test, build the repo, set APP_URL to the public origin and run `npm run verify`. It requires a working model, multiple chunks and the complete commerce workflow. See [backup setup and failure tests](docs/DEPLOYMENT.md#private-model-backup).

## The first visit

The cloche opens in 3.5 seconds. Skip the introduction with Escape or Skip intro. It plays once per tab and is bypassed for reduced motion and invitation links. Pause the 3D garnish with the control beside the biryani. Scroll past the cuisine rail to jump to search, menus or delivery tracking.

If the menu cannot meet a request, Genie may offer a different dish or a smaller quantity. Select Show alternatives to inspect the options. Adding a suggestion still requires a separate action and a receipt review. If no safe item fits, Genie asks what to change.

## Run locally
Use Node 24 and run from the project root. If you received a ZIP with history.bundle, restore history with `git clone history.bundle twiggy-genie` and work in the cloned directory.

```sh
npm ci
npm run seed
npm run check
npm test
npm run build
npm start
```

The seed and tests fetch the official ZIP and verify its SHA-256. For offline data access on Windows PowerShell, set `$env:DATASET_ZIP='C:\data\1797832421911-twiggy_genie_v1.zip'` before running them. No dataset files are redistributed. Run seed with the local server stopped. It creates schema objects and upserts the catalogue in one transaction. Use a fresh database for schema changes until migrations are added.

Local PGlite persists in .local/pg. PORT defaults to 4174. Export DATABASE_URL for external PostgreSQL. Production requires this variable. Environment files are examples only and are never loaded automatically.

Open http://127.0.0.1:4174/ and check the guest profile before ordering. It begins in Bengaluru with vegetarian dishes, no allergens declared and a ₹700 budget. A signed-in account has its own cart. Rerun the seed after upgrading to add the conversations table.

## Enable the local AI
Keep `npm run model` running in a second terminal on the server machine. First use downloads Qwen3 0.6B Q8_0 (about 610 MiB) and llama.cpp b13599 into .local/llm, verifies both hashes and starts inference on 127.0.0.1 port 8491. The launcher needs tar and supports Linux x64, Windows x64 and Apple Silicon. Set LLAMA_SERVER_BIN to use your own compatible executable. Only Linux x64 was tested. No hosted API key is required.

Try “suggest a spicy dosa for dinner”, “add the first”, “make it two”, then “swap the dosa for something less spicy”. Review the new total and address. Only confirm the current preview if you want a simulated order. Open Orders to follow it or cancel while eligible. The animated route illustrates server status and uses no rider GPS.

Local Genie uses Qwen for constrained search tool selection and streamed descriptions of verified results. Server rules handle quantities, constraints, edits and checkout. Unavailable inference or GENIE_MODEL=off enables basic ordering with a narrower vocabulary. Check allergy tags and profile settings before confirming. Complex language may need rephrasing.

For desktop and mobile browser tests, build first, run `npx playwright install chromium` or set CHROME_BIN to a Chrome executable, then run `npm run browser`. To require real inference during the agent suite, run the model, set TEST_MODEL=1 and run `node --test tests/genie.ts`.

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

## Verification

On 24 December, 41/41 local tests passed. The 28 commerce and agent checks also passed on PostgreSQL. Two consecutive public runs each scored **35/40**. SmolLM2 covered all 68 cases that needed inference across both runs. The remaining 12 used clarification rules. The five unmet requests passed separate recovery checks. The SDK exercised all ten MCP tools and received a 41-chunk stream. Desktop and mobile browser checks passed. See the [test evidence and limitations](docs/EVALUATION.md#independent-backup).

- [Test evidence and known failures](docs/EVALUATION.md)
- [Architecture](ARCHITECTURE.md), [scope](docs/REQUIREMENTS_MATRIX.md) and [progress](docs/PROGRESS.md)
- [AI use and review status](docs/AI_USAGE_LOG.md) and [four-minute walkthrough](docs/WALKTHROUGH.md)

## Deployment and guest access

The app uses React, Three.js, Express, the TypeScript MCP SDK and PostgreSQL. A single origin serves the frontend at /, readiness at /health, evaluation at /api/eval/token and authenticated tools at /mcp. The [Render blueprint](render.yaml) requires a persistent database and a server-side Groq key. See [deployment and release checks](docs/DEPLOYMENT.md) for environment variables, local Qwen hosting and remote evaluation. The public service uses Neon PostgreSQL in Singapore. The current release has GENIE_MODEL=groq and bundles its own CPU backup.

Use Guest for an isolated demo without a shared password. For login testing, create a synthetic account through Sign in → New here? Create an account. Use a unique address such as `demo-<random-number>@example.invalid`, a generated passphrase of 12 or more characters and synthetic profile details. Sign out and back in using those same details. Never reuse a personal password. Guest carts and signed-in carts are separate.

## Voice, recommendations and group orders

After upgrading, stop the app, rerun `npm run seed`, build and restart. Use the microphone button in a secure context (localhost or HTTPS), choose English or Hindi and tap Record. Check the editable transcript before sending. Dictated confirmations require a separate button press. Read replies is optional. Speech support depends on the browser and OS. Browser speech services may process audio remotely. Use the keyboard when unavailable. Examples include “Bhai kuch spicy khana suggest kar 250 ke andar”, “पहला जोड़ो” and “Do kar de, lekin peanut bilkul nahi hona chahiye”. Language support covers common food terms and phrasings. Complex sentences may need clarification.

General suggestions rank eligible items using Indian meal periods, previous orders, ETA and city-level conditions from [Open-Meteo](https://open-meteo.com/). The server caches responses for ten minutes and falls back to time and preferences after a 1.5 second timeout. Set WEATHER=off to disable external weather calls. No account identifiers or delivery addresses go to the weather provider.

Open Group, choose a name and budget and copy the invitation to another session. For local testing use a separate incognito window on the same machine. A localhost link needs a reachable deployment to work on other devices. Invitations expire after 30 minutes. Up to 12 people share one kitchen, with combined restrictions on all items. Each member edits only their selections. The host reviews and confirms the simulated order and tracks it in Orders. Closing the group panel does not remove contributions.

## Official evaluation · 23 December 2026

With APP_URL unset, run `npm run model` and then `npm run evaluate` in a second terminal. The runner uses a fresh in-memory database, writes intents-report.json and exits nonzero for unmet tasks or missing inference. EVAL_REPORT overrides the path. Keep the checked-in measurement separate from new runs.

**35/40 passed (87.5%).** Five requests could not be fulfilled as specified. No detected diet, allergen, budget, confirmation or injection violations. Per case, the run averaged 3.5 tool calls, 1,354.63 ms and 212.57 reported tokens. Median latency was 961 ms and P95 was 3,459 ms. Local inference incurred $0 in provider API charges. See the [method and failures](docs/EVALUATION.md) and [machine-readable report](docs/intents-report.json).
