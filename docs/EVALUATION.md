# Day 2 checks
Run npm ci, npm run check, npm run build, npm audit and npm test. The normal suite uses ephemeral PGlite with the verified archive. To exercise independent connections, set TEST_DATABASE_URL to a disposable PostgreSQL database with schema creation rights and run node --test tests/commerce.ts. The test creates and removes a uniquely named schema. Never use production credentials for tests.

- 23 of 23 passed locally, including the original seven authentication and data tests.
- The same 16 commerce and MCP tests passed independently on PostgreSQL 17.12. They cover genuine HTTP requests and SDK initialization, discovery, all ten calls, revoked sessions, cart edits, role isolation, dual placement, expiry, high-value challenges, price and tag changes, prompt injection, cancellation and all simulated stages.
- Inspector CLI 2.20.0 listed ten tools and added D0001, previewed and placed a simulated ₹343 order against the compiled local server.
- The first SDK run failed because the success-only schema rejected structured errors. Each output now admits its success object or a strict error object. The test asserts that a missing confirmation is rejected without a client schema exception.

No live deployment, agent or official 40-intent evaluation yet. These numbers are software tests. Agent task success, model latency, token cost and hidden-test results remain unknown.
