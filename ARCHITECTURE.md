# Architecture
A single TypeScript service keeps authentication and commerce policy in one trust boundary. Parameterised SQL makes scope and transaction boundaries explicit. PGlite runs PostgreSQL locally without a daemon. The pg pool targets hosted PostgreSQL.

```mermaid
flowchart TD
 Client --> Express
 Express --> Validation
 Validation --> Sessions
 Sessions --> active_profiles
 active_profiles --> accounts
 ZIP --> Checksum
 Checksum --> ValidationOfRows
 ValidationOfRows --> restaurants
 restaurants --> dishes
```

Each account has a unique UUID, optional login pair and versioned profile. Each session digest references one account. The active_profiles view excludes expired sessions and credential hashes. Profile reads and writes derive ownership from the token digest. This is application-scoped SQL, not database role isolation. Only trusted service code may access the pool. The group service checks membership before returning shared state.

The seed validates CSV parity, 20 restaurants per city, 25 dishes per restaurant, exact IDs, coordinates, prices and structured tags. The 430 zero-spice values are retained despite the README range. Descriptions remain untrusted text. Expected outcomes stay outside runtime tables.

## Ordering

```mermaid
flowchart TD
  MCP[Streamable HTTP] --> Auth[Bearer authentication]
  REST[REST routes] --> Auth
  Auth --> Commerce[Strict shared commerce contracts]
  Commerce --> Discovery[Search and menu]
  Commerce --> Cart[Versioned cart]
  Cart --> Preview[Five-minute preview]
  Preview --> Check[Revalidate under row locks]
  Check -->|Above ₹2000| Challenge[Second consent]
  Challenge --> Check
  Check -->|Authorized| Order[Simulated order]
```

The SDK server and transport live for one HTTP request. The user comes from the active session, never tool arguments. A transaction locks the account before reading its cart. This serializes mutations and profile edits per owner. Cart lines map original dish IDs to quantities. A failed mutation rolls back. Cart restrictions can only narrow the saved policy and reset on emptying the cart. Menu and discovery apply their supplied filters plus profile rules. Pass conversational restrictions explicitly across calls.

The server locks the selected dishes and restaurants in shared mode. It computes travel minutes as ceil(60 × Haversine km / 25), assuming 25 km/h with no routing or traffic data. ETA adds prep minutes. For one restaurant the slowest line determines the cart ETA. The estimated field flags the fallback city centre. All prices use integer rupees, no fees. Dataset is_open controls availability.

A preview stores a digest of a random 256-bit secret and a fingerprint of the complete validated receipt. Cart and profile versions bind edits, even if a user restores previous values. Above ₹2,000 the first placement returns a new challenge whose digest is stored on that preview. A fresh explicit acknowledgement is required. The transaction revalidates tags, availability, price, deadline, ownership and expiry. Consuming the preview, inserting a unique order and emptying the cart commit together. Retries fail safely without a duplicate purchase.

Orders store the original receipt, placement timestamp, simulation interval and cancellation flag. Reads derive PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED from database time, so no in-memory timer is needed. Cancellation locks the order and is restricted to the first two stages. ORDER_STEP_MS defaults to 30000 and is captured per order.

## Service and deployment boundaries

```mermaid
flowchart LR
  Browser[React and Three.js] -->|HTTPS| App[Node 24 and Express]
  External[External SDK client] -->|Bearer and Streamable HTTP| Tools
  App -->|Authenticated chat| Agent[Genie]
  Agent -->|Loopback with caller bearer| Tools[MCP endpoint]
  App -->|Direct cart operations| Policy[Commerce policy]
  Tools --> Policy
  Agent -->|Search text and menu facts| Model[Local Qwen or Groq with private SmolLM2 fallback]
  Agent -->|City centre only| Weather[Open-Meteo]
  Policy --> PG[(PostgreSQL)]
  App -->|Account and group transactions| PG
  PG -->|Status from database clock| App
  App -->|Chat and order SSE| Browser
```

The external and internal MCP routes share the same endpoint. The loopback path uses the actual listening port, independent of the public URL. The model can propose a search, never a checkout. Typed filters and local policy restrict results and the narration validator checks prefixes against verified menu sentences. If Groq fails, a grammar-constrained CPU model can finish a verified response without replaying tools. If neither model completes, guided ordering remains available. Optional weather and preference lookups overlap search planning. The ranker takes three distinct dish names in one ordered pass.

Accounts own sessions, a cart, conversations, previews and orders. Sessions expire and store only bearer digests. Conversations retain up to 30 message pairs and the current pending proof digest. Parties store a host, expiring invitation digest, member quantities and version. Party previews bind the group ID as well as the host. All contributions share one kitchen and use the strictest applicable diet and combined allergens. Individual budgets and aggregate budget are checked before placement.

One Node instance simplifies session quotas and per-account turn serialization. Multiple replicas would need shared rate limiting and turn locks. Hosted PostgreSQL persists independently. Readiness checks refuse an empty catalogue. The build stores only the verified archive outside public paths. The Node service starts the CPU model and database checks concurrently. A transaction records the archive and schema version after successful seeding. Startup skips catalogue upserts if that version matches and both table counts are correct. This checks version and row counts, not edits to individual fields. Use an explicit seed to restore edited rows. This strategy suits the supplied small catalogue. Larger deployments should separate migrations and data loading from web startup.

## Static frontend and inference scheduling

The [static storefront](https://twiggy-genie-amal09.onrender.com) serves the same compiled React app from the CDN. The original web service still serves a same-origin copy and owns the API and MCP endpoint. The browser can accept a draft while the service wakes. It retries only the readiness probe during startup. A successful JSON health response precedes guest registration. Each origin has its own browser session storage.

There is one private model slot. Calls enter a FIFO with at most eight waiting requests. The permit covers response consumption and releases on completion, abort or failure. No text, profile or cart data is reused between callers. Queue time counts against the shared 52-second inference budget for the turn. Each admitted CPU request has at most 18 seconds to finish. When the queue is full or the budget expires, the app can fall back to guided decisions. CPU work never retries a cart mutation.

## Release safeguards

A separate FIFO admits one password derivation at a time with four waiting slots and a 15-second admission timeout. It does not consume model permits. Registration and login retain the existing IP quota. The weather cache is keyed by city and shared across concurrent requests. Only fixed city-centre coordinates are sent to the provider. The intent parser and the private inference scheduler are described in [Genie](docs/GENIE.md#spoken-limits-and-comparisons).
