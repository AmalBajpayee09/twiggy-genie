# Genie request flow

The React client loads the account, cart and GET /api/genie snapshot. POST /api/genie accepts a text turn plus optional menu pick, cart edit or confirmation proof. Both routes use the session bearer. The server serializes turns per owner within one process. For multiple replicas, add distributed turn locking. Commerce writes are independently serialized in the database.

Local Qwen or hosted GPT-OSS 20B proposes a search query through a single allowed function. The server intersects food terms with the request and applies typed restrictions. The authenticated MCP client can make up to eight calls per turn. The menu supplies prices, ETA and spice. Local inference uses a grammar. On Groq, the server checks each streamed fragment against possible sentences derived from the menu. It retries one short HTTP 429 before any output, with a 15-second deadline per model request. An unavailable model is disclosed in the turn. SSE events carry tool names, opt-in alternative counts, choices, text deltas, previews, challenges, orders and final usage. Never log complete event payloads.

A confirmation must match the pending preview digest and an explicit affirmative reply. A high-value challenge requires another affirmative. Refreshing the browser requires a fresh review before checkout. DELETE /api/genie clears conversation state. PUT /api/memory controls learning. Only delivered orders from the latest 50 orders after the reset cutoff contribute.

GET /api/live sends an initial snapshot and changed order states. It checks session and database time every second, sends a heartbeat every 15 ticks and stops on disconnect. The browser reconnects to get the latest snapshot. Disable proxy buffering for both event streams.
