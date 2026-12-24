# Genie request flow

The React client loads the account, cart and GET /api/genie snapshot. POST /api/genie accepts a text turn plus optional menu pick, cart edit or confirmation proof. Both routes use the session bearer. The server serializes turns per owner within one process. For multiple replicas, add distributed turn locking. Commerce writes are independently serialized in the database.

Local Qwen or hosted GPT-OSS 20B proposes a search query through a single allowed function. The server intersects food terms with the request and applies typed restrictions. The authenticated MCP client can make up to eight calls per turn. The menu supplies prices, ETA and spice. Local inference uses a grammar. On Groq, the server checks each streamed fragment against possible sentences derived from the menu. With the sidecar enabled, Groq has five seconds per model call. A throttle switches the process to private inference for a cooldown of one minute to one hour based on Retry-After. After that the next turn can try Groq again. Only a host without the sidecar retries a short rejection directly. An unavailable model is disclosed in the turn. SSE events carry tool names, opt-in alternative counts, choices, text deltas, previews, challenges, orders and final usage. Never log complete event payloads.

A confirmation must match the pending preview digest and an explicit affirmative reply. A high-value challenge requires another affirmative. Refreshing the browser requires a fresh review before checkout. DELETE /api/genie clears conversation state. PUT /api/memory controls learning. Only delivered orders from the latest 50 orders after the reset cutoff contribute.

GET /api/live sends an initial snapshot and changed order states. It checks session and database time every second, sends a heartbeat every 15 ticks and stops on disconnect. The browser reconnects to get the latest snapshot. Disable proxy buffering for both event streams.


## Constrained backup

A timeout, missing upstream key, invalid tool call or service failure can route inference to SmolLM2. When planning is needed, the backup generates a short JSON string chosen from the normalized food terms or an empty query. The adapter checks membership and constructs the search argument. This avoids generating a full tool envelope on a single CPU thread. It cannot issue checkout calls. The server rechecks the entire search plan and applies the same dietary and commerce restrictions as on the primary path. The backup has one active call and up to eight waiting calls. An admitted model call has an 18-second deadline within a shared 52-second inference budget, including queue time.

If Groq has already emitted a valid prefix, the backup grammar allows only suffixes that complete a verified menu sentence. No cart tool or order is replayed. On cancellation the client stops consuming tokens. When both providers fail, guided responses remain available. The provider in the final event describes the completing model. A mixed turn may have used both. Usage totals may omit interrupted upstream work.

## Spoken limits and comparisons

The parser normalizes common English, Hindi and Hinglish expressions before building structured search filters. A spoken cap is checked against both the saved profile and remaining cart total. “Within half an hour” means 30 minutes. “Rating above 4.8” applies a strict dish threshold. Ask for a restaurant rating to filter kitchens. Lactose intolerance maps conservatively to the dairy tag. Unsupported restrictions trigger a question and invalidate the previous shortlist. Clarify the tagged exclusion or explicitly clear the cart to restart.

Comparisons use the last offered IDs, recheck eligibility and preserve ties. Selection creates a preview. Consent is a separate turn. This is bounded language support. Unrecognized phrasing can still require rewording.

The full model tool accepts a query and an optional ranking preference from a fixed list. It cannot authorize changes. On the CPU route, zero or one recognized food term normally needs no planning call. The service searches directly, then streams a short, constrained description if there is a match. A rules-only refusal has no inference fee. Swaps and multi-term searches can still use planning.

City weather can warm on guest creation on Render. A suggestion waits at most 1.5 seconds for the shared result. Each provider request can run for up to 12 seconds in the background. Open-Meteo failures use the current hourly [MET Norway forecast](https://api.met.no/weatherapi/locationforecast/2.0/documentation). The app summarizes temperature and next-hour precipitation under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). A primary 429 starts a cooldown of at least ten minutes. Cache successful responses for at least ten minutes, observe MET expiry and cache total failures for one minute. When unavailable, use the meal period and preferences. Neutral readings display temperature. Rain and heat affect ranking.
