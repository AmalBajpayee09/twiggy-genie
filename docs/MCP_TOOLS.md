# Commerce contract
Use POST /mcp with a fresh bearer token and a Streamable HTTP client. The stateless transport returns JSON. A standalone GET stream is unsupported and returns 405. Browser requests carrying Origin must match APP_ORIGIN exactly. Individual REST calls use POST /api/commerce/{tool_name} with identical JSON arguments and the same bearer. Use the SDK tools/list schemas for exact constraints.

|Tool|Example arguments|Result|
|---|---|---|
|search_restaurants|{"cuisine":"South Indian","max_price":350,"min_spice":3,"max_eta":35}|Open restaurants and matching dishes|
|get_menu|{"restaurant_id":"R001"}|Eligible dishes with ETA and tags|
|add_to_cart|{"dish_id":"D0001","quantity":1}|Updated cart|
|update_cart_item|{"dish_id":"D0001","replacement_id":"D0005","quantity":1}|Atomic swap, omit replacement to set quantity or use zero to remove|
|clear_cart|{}|Empty cart|
|view_cart|{}|Current validated receipt|
|preview_order|{}|Receipt, confirmation_id, expires_at and high_value|
|place_order|{"confirmation_id":"<from preview>"}|Simulated order or second consent challenge|
|track_order|{"order_id":"<from placement>"}|Current simulated status|
|cancel_order|{"order_id":"<from placement>"}|CANCELLED if still early enough|

For a Bengaluru veg profile with ₹500 and peanut exclusion, try R001 and D0001, then preview. Show all items, quantities, total, address and ETA and wait for yes. For a separate ₹3000 profile, six D0001 items total ₹2058. The first confirmed placement returns HIGH_VALUE_CONFIRMATION_REQUIRED with a challenge. Ask again. Only on a second yes send the same confirmation_id plus high_value_ack equal to the challenge. Never auto-acknowledge. A wrong acknowledgement rotates the challenge. The server enforces this protocol. External clients are responsible for obtaining actual human consent.

All queries stay within the saved delivery city. Search accepts query, city, cuisine, min_rating and limit. Search and menu accept min_dish_rating, min_spice, max_spice, max_price and the common restrictions diet, allergens, max_eta and budget. Carry these restrictions to add_to_cart or preview_order for enforcement on the whole cart. Quantities are 1–20 per dish. A profile change or cart edit requires a fresh preview.

MCP failures set isError and include structuredContent.error. REST uses HTTP 400, 403 or 409 for invalid arguments, forbidden access or business conflicts. Never retry an expired, consumed or changed preview automatically. Ask for a new preview. Do not treat a missing allergen tag as medical assurance.
