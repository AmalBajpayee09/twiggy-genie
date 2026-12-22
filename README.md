# Twiggy Genie
India AI Open · AI Engineer Build. Search compatible dishes, edit a cart, preview a simulated purchase and track or cancel an order through the same authenticated REST and MCP service. The React client streams Genie replies and simulated order progress. Public deployment is pending. No real payments or deliveries.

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

Genie uses Qwen for constrained search tool selection and streamed descriptions of verified results. Server rules handle quantities, constraints, edits and checkout. Unavailable inference or GENIE_MODEL=off enables basic ordering with a narrower vocabulary. Check allergy tags and profile settings before confirming. Complex language may need rephrasing.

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
23 distinct local tests passed. The 16 commerce and MCP tests also passed against PostgreSQL 17.12. Inspector discovered ten tools and placed a simulated ₹343 order. The official TypeScript SDK client invoked all ten. [Test evidence and reproduction](docs/EVALUATION.md). Official agent evaluation has not started. See [progress](docs/PROGRESS.md), [scope](docs/REQUIREMENTS_MATRIX.md), [architecture](ARCHITECTURE.md) and [AI usage](docs/AI_USAGE_LOG.md).
