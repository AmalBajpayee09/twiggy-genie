# Deployment and acceptance

The release runs one Node 24 service for UI, REST, SSE and Streamable HTTP MCP. PostgreSQL must persist independently of the web instance. One replica keeps in-process turn serialization and rate limits consistent. All purchases are simulated.

## Live installation

The [CDN storefront](https://twiggy-genie-amal09.onrender.com) uses the [API and original frontend](https://twiggy-genie-fggx.onrender.com) on a free Singapore Render web service with manual deployments from main and a separate free Neon PostgreSQL project. The hosted release uses GENIE_MODEL=groq and GROQ_API_KEY in Render. The verifier requires actual streamed model output. Restrict inference to a free plan. Keep the same DATABASE_URL across releases.

## Static storefront

Deploy a Render static site from the same commit with `npm ci --include=dev && node scripts/web.mjs --cdn` and publish only `dist/site`. No credentials belong in this build. The API origin is fixed in scripts/web.mjs. Set the exact trusted storefront origin in src/app.ts before enabling a different domain. Both releases are manual. Deploy both when client code changes. The original same-origin UI remains available.

The CDN serves HTML, styles, scripts, fonts and food assets while the API sleeps. On page load the app probes /health and checks for a successful JSON response. HTML warm-up responses, temporary network errors and HTTP 502 trigger bounded backoff for about 95 seconds. The message field remains editable. Submitting waits for a ready session. Guest registration, checkout and other writes are never automatically replayed. No scheduled traffic or paid instance is required. [Free service limits](https://render.com/docs/free) still apply to the API and MCP. Allow startup time before an external MCP demonstration.

## Private model backup

Keep the same environment during build and startup. With GENIE_MODEL=groq, `npm run prepare-catalogue` downloads the pinned [SmolLM2 135M Instruct Q4_0 model](https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/tree/09816acd5d99df7be770d85ea30822623dab342c) and [llama.cpp b13599](https://github.com/ggml-org/llama.cpp/releases/tag/b13599) into ignored .local/llm storage. Both downloads are checked against SHA-256 before use. Preserve this directory when packaging the release. Keep the model outside both static directories. The model is approximately 92 MB. The local Linux smoke test observed about 210 MiB resident memory in the inference process alone. Leave room for Node and password hashing. With this backup enabled, one password derivation may run at a time. Concurrent login attempts can receive TRY_AGAIN.

The production launcher seeds the database and starts llama-server on 127.0.0.1 port 8492 with one slot, one inference thread and a 768-token context. A supervisor retries failed starts with backoff. No credentials are forwarded to the child. Check startup logs for “SmolLM2 ready on loopback”. The database health endpoint alone does not confirm inference.

- Use GENIE_MODEL=smol during build and startup for a CPU-only deployment. No Groq key is required in this mode.
- GENIE_BACKUP=off disables the sidecar. GENIE_MODEL=off disables inference entirely.
- After `npm ci` and `npm run build`, run `node scripts/check-fallback.mjs` on a development host with port 8492 free. It downloads verified files and simulates upstream failures only. Backup inference is real. It does not use a live API key.
- Set EXPECT_PROVIDER=smol when verifying a known outage or a CPU-only release. Unset it for normal automatic routing. The browser test simulates speech events.

## Render and Neon

1. Use a dedicated empty Neon database with permission to create schema objects. Use a direct connection URL with `sslmode=verify-full`. Preserve the password encoding and any channel binding setting. Put the URL in DATABASE_URL in the host’s secret manager.
2. Import [the repository](https://github.com/AmalBajpayee09/twiggy-genie) as a Render Blueprint using [render.yaml](../render.yaml). Review the free plan, region, quota and billing settings. Do not accept paid upgrades. Set GROQ_API_KEY in the secret manager for a free-only inference account. No secret belongs in Git, screenshots or chat. Select manual releases.
3. The build installs locked development tools, compiles server and frontend and saves a checksum-verified catalogue outside the public static directories. First startup validates it again, creates schema objects and upserts the catalogue. Subsequent starts check the version marker and counts before reusing the tables. Explicit npm run seed always validates and upserts. A missing secret or failed seed stops startup. Use a database backup before future schema changes.
4. APP_ORIGIN defaults to RENDER_EXTERNAL_URL. For a custom domain use its precise HTTPS origin. TRUST_PROXY_HOPS=1 assumes one trusted ingress and no direct public route to the process. Adjust only after confirming the network path. Terminate TLS at the ingress, forward Authorization, allow streaming without buffering and keep the idle timeout above 15 seconds.
5. For a self-managed server, use the same build command and PostgreSQL, omit GENIE_MODEL=groq and start `npm run model` on the same host before `npm run serve`. The loopback model server must remain private. Do not run Qwen on a memory-constrained free web instance. GENIE_MODEL=off is diagnostic only.

## Release checks

Run the following in PowerShell from a separate machine after installing dependencies, building and installing Playwright Chromium. Set APP_URL to the backend origin without a path. These checks create synthetic users, chats and simulated orders on that origin.

```powershell
$env:APP_URL = Read-Host "Backend HTTPS origin"
npm run verify
node scripts/concurrent.mjs
node scripts/rehearse.mjs
$env:JUDGE_REPORT = "judge-live.json"
npm run judge
Remove-Item Env:JUDGE_REPORT
node scripts/judging.mjs
node scripts/recovery.mjs
npm run browser
$env:API_ORIGIN = $env:APP_URL
$env:APP_URL = 'https://twiggy-genie-amal09.onrender.com'
npm run browser
$env:APP_URL = $env:API_ORIGIN
Remove-Item Env:API_ORIGIN
node scripts/tracking.mjs
$env:EVAL_INTERVAL_MS = '11000'
$env:EVAL_REPORT = 'intents-report.json'
npm run evaluate
$env:EVAL_REPORT = 'intents-repeat.json'
npm run evaluate
Remove-Item Env:APP_URL, Env:EVAL_REPORT, Env:EVAL_INTERVAL_MS
```

The tracking check places one simulated ₹343 order and reconnects after acceptance. Allow about two minutes with default stage times. The MCP verifier checks no-transform and actual chunk delivery because the edge can consume the upstream X-Accel-Buffering header. It also requires model output.

Check the printed reports even on nonzero exit. A quota failure, missing inference or failed task needs investigation. Never paste raw tokens into a submission. Use a clean browser profile to verify signup, guest access, SSE, group invitation and tracking. Browser automation supplies simulated speech events. The owner confirmed the physical microphone and speaker. Recheck permissions on a new origin and check live weather when available. Check persistence by refreshing and restarting. Review failures and roll back to the previous tested service revision if needed. Protect database backups separately.

| Judge surface | Path on the verified origin |
|---|---|
| Guest interface | / |
| Readiness | /health |
| Evaluation session | POST /api/eval/token |
| MCP | POST /mcp |
| Streamed turn | POST /api/genie |
| Order events | GET /api/live |

A public URL must be recorded only after testing. Render free services can sleep after 15 idle minutes. Cold starts, monthly quotas, provider throttling and database suspension can affect judging. Confirm access through 31 January 2027. No uptime guarantee or paid resource is assumed. Review [Render limits](https://render.com/docs/free), [Neon limits](https://neon.com/pricing) and [Groq limits](https://console.groq.com/docs/rate-limits) before release.


## Release diagnostics

Run the remote commands sequentially when measuring normal latency on the free CPU. The rehearsal places a simulated order with a new profile and waits for delivery. The 100-case suite creates a separate evaluation profile per case. JUDGE_CONCURRENCY accepts 1–4 workers. Use an output path outside the repository when preserving evidence. The live site does not need the test runner or its reports.

City forecasts use fixed city coordinates. Set WEATHER=off to disable both providers. A shared hosting IP can receive HTTP 429. Look for the source in an open-ended suggestion, such as “Recommend something”. A meal-only label means no timely reading was available. Allow a background fetch to finish before trying again. No provider key is required.
