# Architecture
A single TypeScript service keeps auth and future commerce policy in one trust boundary. Parameterised SQL makes scope and transaction boundaries explicit. PGlite runs PostgreSQL locally without a daemon. The pg pool targets hosted PostgreSQL.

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

Each account has a unique UUID, optional login pair and versioned profile. Each session digest references one account. The active_profiles view excludes expired sessions and credential hashes. Profile reads and writes derive ownership from the token digest. This is application-scoped SQL, not database role isolation. Only trusted service code may access the pool. Add scoped ownership checks for every future table.

The seed validates CSV parity, 20 restaurants per city, 25 dishes per restaurant, exact IDs, coordinates, prices and structured tags. The 430 zero-spice values are retained despite the README range. Descriptions remain untrusted text. Expected outcomes stay outside runtime tables.

## Planned checkout
Both Genie and external clients will call authenticated Streamable HTTP MCP. Filter using structured tags and apply the same checks again at mutation, preview and placement. Use one restaurant per cart. Preview binds a random single-use token to owner, cart and profile versions, total, address and expiry. Lock and revalidate in a transaction. Require a separate high-value acknowledgement above ₹2,000. External clients must obtain human consent. Persist simulated timestamps for PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED and restrict cancellation to early stages.
