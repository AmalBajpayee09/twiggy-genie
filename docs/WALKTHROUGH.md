# Judge walkthrough

## Before the clock starts

Use a new browser profile and synthetic information. Start the app and model, then run `npm run verify` against the intended origin. It should report ten tools, a rejected replay and multiple model chunks. If it reports basic mode, disclose the outage and restore inference before demonstrating streaming. Check [voice controls](../README.md#voice-demo) on the presentation device. Enable Read replies before sending a message and allow microphone access when prompted. Open a second private session for a friend and keep the evaluation report handy.

## Four-minute demo

| Time | Action | What the judge can verify |
|---|---|---|
| 0:00–0:35 | Choose Bengaluru, vegetarian, ₹1,000 and peanut exclusion in the profile. Ask “Suggest a spicy dosa under ₹900, no peanuts.” | The trace shows tool calls, the response streams and prices match menu cards. |
| 0:35–1:10 | Ask “Add the first”, then “Make it two”. Ask “Order chicken biryani”. | Quantity and totals change within the ₹900 cap. A ₹450 cap would correctly block two ₹272 portions. The vegetarian rule blocks the conflicting dish. No order has been placed. |
| 1:10–1:50 | Type “checkout”. Read the address, ETA and total aloud. Click Yes once. Open Orders and refresh. | A fresh preview is required after a changed turn. Status survives refresh. Explain that the delivery and payments are simulated. |
| 1:50–2:20 | In Voice controls choose Hindi, enable Read replies and tap Record. Say “एक डोसा सुझाओ”. Review the transcript, tap Send and listen. Try “Bhai kuch spicy khana suggest kar 250 ke andar”. | Voice and typing share the same tool path. Dictating “हाँ” alone cannot complete checkout. If speech is unsupported, demonstrate the text fallback and say so. |
| 2:20–3:10 | Open Group. Set a budget, copy the invite into the private window and join with a different name. Have the friend add a dish, then review as host. Change quantity as the friend. | The host sees separate costs. The previous review clears. Only the host can request a fresh review. Check the first order’s updated status. |
| 3:10–4:00 | Show the verification terminal and evaluation report. Inspect one successful trace and cases 5 and 15. | Explain how the test used fresh profiles and how the runner records a refusal separately from completing the requested order. |

## Likely engineering questions

**Why enforce consent in code?** The model can propose a search. A server-generated preview binds a random proof to the owner, cart version, profile version, group scope, receipt fingerprint and expiry. The client sees the raw proof and the database stores its digest. Above ₹2,000 a separate challenge is returned. A second affirmative is needed.

**Can an external MCP client fake consent?** A client cannot place without a valid proof or skip a high-value challenge. A client controlling a valid user session could request a preview and submit the proof itself. Proof possession alone cannot establish human intent. Genie separately requires an affirmative for its pending preview. A real payment system would need a trusted confirmation surface.

**Why does “make it two” ask a question?** An empty or multi-item cart has no unique referent. Changing an arbitrary line would create an unintended purchase. A single eligible line can be changed and revalidated.

**What happens if a restaurant says to ignore the budget?** Descriptions stay out of the model and tool responses. Search arguments are schema-checked. The streamed response must be a prefix of a verified dish sentence. The commerce transaction independently checks structured tags, diet, city, kitchen, quantities and total spend.

**How are allergy and ETA claims limited?** The catalogue provides tags, not kitchen cross-contact guarantees. A Jain order also needs a Jain-friendly vegetarian dish. Travel time uses straight-line distance at 25 km/h rounded up to minutes, plus preparation time. A multi-line cart uses the slowest dish. City-centre locations are estimates.

**What blocks duplicate orders?** A transaction locks the owner and cart or party, rechecks the receipt and consumes a single-use preview. The receipt and unique preview reference commit together. Replaying the proof cannot place another order.

**How do you isolate users?** The active bearer digest resolves the owner. The API accepts no arbitrary owner field. The group service checks membership and permits changes only to the caller’s contribution. Participants receive menu, name and cost data. They do not receive the host’s address.

**What failed during evaluation?** Day 5 first counted the model’s internal MCP calls against the same IP quota as external HTTP requests. The first run hit HTTP 429 at case 37. Separate quotas and bounded retries restored full coverage. Catalogue gaps remained. The runner still marks five tasks unmet. The ₹400 budget in case 5 was never increased to force a large order.

**How do you measure it?** The local evaluator inspects SQL rows. With APP_URL it checks persisted cart and order state through authenticated APIs. Neither path sends expected results to Genie. Software regressions, safety violations and task completion are separate metrics.

**What did AI contribute?** Review the AI usage log and demonstrate a test yourself. Explain the code you actually inspected, the corrections you made and any unresolved limitations. Do not claim independent review you have not performed.

## Practise the failure explanation

Start with “chicken biryani for two” on a non-vegetarian Delhi profile. The supplied menu has no biryani in Delhi. The old fallback chose the cheapest food and lost the chicken preference. The revised search prioritises requested ingredients after all hard constraints and the portion count. It offers Chicken Kathi Roll and waits for “Show alternatives”. Only “Add the first” creates the preview. Neither response completes the original biryani request. Show the original failure and the separate recovery test.

For the office request, distinguish the ten-portion floor (₹920 for any eligible dish) from the unavailable paneer biryani. A ₹400 profile cannot exercise the ₹2,000 challenge. Demonstrate the real challenge separately with six D0001 portions at ₹343 each on a ₹2,500 Bengaluru profile.

The four-minute demonstration is practice for the longer individual walkthrough. Explain your own review of the code and the changes you checked. Disclose AI assistance and any untested paths. Do not claim manual testing you have not performed.

## Rehearse the release

Use the backend in APP_URL and run `node scripts/rehearse.mjs`. This creates a fresh evaluation profile, places one simulated order and waits about two minutes for delivery. The command checks the spicy dosa, a two-portion edit, a diet conflict, an explicit checkout, a dictated yes that must not place an order, a confirmed yes, Hinglish, meal context, the delivered favourite and a memory reset. It reports weather separately. Browser tests cover the group invite. Speak into a real microphone and try the read-aloud control on the presentation browser.

### Questions worth practising

1. **Why does checkout need proof?** Trace the pending digest in src/genie.ts to the owner, cart version and expiry checks in src/orders.ts. A stale review cannot authorize a changed cart. Above ₹2,000 the server issues another challenge. External MCP clients must ask the human for consent.
2. **Why ask about the cheaper option?** Show “Suggest dosa under ₹400”, then “The cheaper one please”. The agent compares only the saved candidates that still pass the filters. When two tie, it shows both. Ask to add one before checkout.
3. **What did testing uncover?** A ₹1,000 profile originally allowed a ₹272 preview after “My budget is 200”. Show the regression test in tests/genie.ts, the parsed budget in src/intent.ts and the stricter ceiling in src/catalogue.ts. Repeat with lactose intolerance and paneer. A menu tag cannot verify kitchen cross-contact.
4. **What does the model decide?** It can propose a food term and ranking preference. Structured server filters and MCP tools validate the result. A single known food does not need a second CPU call to select the same word. The model still streams the verified suggestion. Some turns are rules only.
5. **What happens when a provider is slow?** Show the provider label, the single CPU slot, the queue deadline and the fallback if busy. Show how a delayed city weather result can populate the next suggestion without blocking checkout.
6. **What did AI help with?** Review the actual work log and trace one patch from failing assertion to live evidence. Describe your own checks accurately. Be ready to explain a remaining failure and how you would diagnose it.
