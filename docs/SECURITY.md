# Security
Scrypt N=131072, r=8, p=1 with random salts and constant-time comparison. Two simultaneous password operations per process. Opaque random 256-bit tokens stored as SHA-256 digests. Evaluation TTL 2 hours, account TTL 24 hours. Logout revokes one token. No cross-origin allowance. Helmet, no-store, 12 KB JSON cap and per-process IP quotas. Unsupported allergen labels fail closed. Tags cannot establish medical safety.

Before deployment verify TLS, configure trusted proxy hops, distributed limits if scaled, evaluation account cleanup, least-privilege DB roles and migration policy. Install Gitleaks v8 on PATH. The pre-push hook scans all refs and fails closed when missing.
