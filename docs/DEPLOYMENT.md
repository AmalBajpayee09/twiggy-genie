# Deployment and acceptance

The release runs one Node 24 service for UI, REST, SSE and Streamable HTTP MCP. PostgreSQL must persist independently of the web instance. One replica keeps in-process turn serialization and rate limits consistent. All purchases are simulated.

## Live installation

The [public demo](https://twiggy-genie-fggx.onrender.com) runs on a free Singapore Render web service with manual deployments from main and a separate free Neon PostgreSQL project. The initial release uses GENIE_MODEL=off. The hosted verifier must report a missing model in this configuration. For a full release, configure GROQ_API_KEY and GENIE_MODEL=groq together in Render, deploy and repeat the checks. Restrict inference to a free plan. Keep the same DATABASE_URL across releases.

## Render and Neon

1. Use a dedicated empty Neon database with permission to create schema objects. Use a direct connection URL with `sslmode=verify-full`. Preserve the password encoding and any channel binding setting. Put the URL in DATABASE_URL in the host’s secret manager.
2. Import [the repository](https://github.com/AmalBajpayee09/twiggy-genie) as a Render Blueprint using [render.yaml](../render.yaml). Review the free plan, region, quota and billing settings. Do not accept paid upgrades. Set GROQ_API_KEY in the secret manager for a free-only inference account. No secret belongs in Git, screenshots or chat. Select manual releases.
3. The build installs locked development tools, compiles server and frontend and saves a checksum-verified catalogue outside the public static directories. The service validates it again, creates schema objects, upserts the two catalogue tables and starts the server on PORT. A missing secret or failed seed stops startup. Use a database backup before future schema changes.
4. APP_ORIGIN defaults to RENDER_EXTERNAL_URL. For a custom domain use its precise HTTPS origin. TRUST_PROXY_HOPS=1 assumes one trusted ingress and no direct public route to the process. Adjust only after confirming the network path. Terminate TLS at the ingress, forward Authorization, allow streaming without buffering and keep the idle timeout above 15 seconds.
5. For a self-managed server, use the same build command and PostgreSQL, omit GENIE_MODEL=groq and start `npm run model` on the same host before `npm run serve`. The loopback model server must remain private. Do not run Qwen on a memory-constrained free web instance. GENIE_MODEL=off is diagnostic only.

## Release checks

Run the following in PowerShell from a separate machine after installing dependencies, building and installing Playwright Chromium. Set APP_URL to the verified origin without a path. These checks create synthetic users, chats and simulated orders on that origin.

```powershell
$env:APP_URL = Read-Host "Deployed HTTPS origin"
npm run verify
npm run browser
node scripts/tracking.mjs
$env:EVAL_REPORT = 'intents-report.json'
npm run evaluate
$env:EVAL_REPORT = 'intents-repeat.json'
npm run evaluate
Remove-Item Env:APP_URL, Env:EVAL_REPORT
```

The tracking check places one simulated ₹343 order and reconnects after acceptance. Allow about two minutes with default stage times. The MCP verifier checks no-transform and actual chunk delivery because the edge can consume the upstream X-Accel-Buffering header. It also requires model output.

Check the printed reports even on nonzero exit. A quota failure, missing inference or failed task needs investigation. Never paste raw tokens into a submission. Use a clean browser profile to verify signup, guest access, SSE, group invitation and tracking. Browser automation supplies simulated speech events. Manually test a real microphone, speaker and live weather. Check persistence by refreshing and restarting. Review failures and roll back to the previous tested service revision if needed. Protect database backups separately.

| Judge surface | Path on the verified origin |
|---|---|
| Guest interface | / |
| Readiness | /health |
| Evaluation session | POST /api/eval/token |
| MCP | POST /mcp |
| Streamed turn | POST /api/genie |
| Order events | GET /api/live |

A public URL must be recorded only after testing. Render free services can sleep after 15 idle minutes. Cold starts, monthly quotas, provider throttling and database suspension can affect judging. Confirm access through 31 January 2027. No uptime guarantee or paid resource is assumed. Review [Render limits](https://render.com/docs/free), [Neon limits](https://neon.com/pricing) and [Groq limits](https://console.groq.com/docs/rate-limits) before release.
