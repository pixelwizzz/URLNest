# ADR-008: Single-Administrator Access

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

URLNest targets individuals, developers, and small teams sharing one administrator account. Multi-tenancy, RBAC, OAuth/SSO, and public user registration add substantial schema, UI, and security surface area that is out of scope for v1.0.

## Alternatives

1. **Multi-user accounts with registration and roles:** requires invite flows, permission checks per resource, password resets via email, and multi-tenant isolation.
2. **Environment-variable static password or default credentials:** convenient but violates security best practices (weak or forgotten defaults).
3. **Single administrator created once via `SETUP_TOKEN`:** enforces a single row in `users` using a `singleton boolean UNIQUE CHECK (singleton = true)` constraint, protected during initial setup by a one-time `SETUP_TOKEN` generated at install time.

## Decision

Support exactly one administrator account created via `POST /api/v1/setup` with a valid `SETUP_TOKEN`. Enforce the single-administrator invariant at the database level (`singleton` unique constraint) so concurrent setup requests cannot create multiple accounts. No public registration or default credentials exist.

## Consequences

- Management APIs, dashboard UI, and analytics queries remain clean without tenant/ownership complexity.
- If an operator forgets the administrator password, recovery is documented via database/CLI reset rather than SMTP email flows.
- Adding multi-user support in a future major release would require a deliberate schema and auth ADR.
