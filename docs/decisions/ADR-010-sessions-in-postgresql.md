# ADR-010: Sessions in PostgreSQL

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

The administrator dashboard and management APIs require stateful authentication that supports immediate revocation (on logout or password change), idle and absolute timeouts, and CSRF protection without storing sensitive tokens in plaintext.

## Alternatives

1. **Stateless JWTs in cookies:** cannot be revoked immediately on logout or password change without maintaining a separate revocation list.
2. **Sessions stored only in Redis:** fast, but violates the principle that Redis holds only disposable cache/queue data (`ADR-002`)—losing Redis would unexpectedly log out administrators.
3. **Opaque random tokens stored as SHA-256 hashes in PostgreSQL:** supports immediate revocation, per-session CSRF tokens, and survival across Redis restarts.

## Decision

Store administrator sessions in the PostgreSQL `sessions` table. Issue a 32-byte cryptographically random token in an `HttpOnly`, `SameSite=Lax` cookie (`urlnest_session`, `Secure` configurable for local HTTP), storing only `SHA-256(token)` as `token_hash`. Enforce a 24-hour idle timeout and a 7-day absolute expiration, bind a `csrf_token` to each session, and revoke all sessions upon password change.

## Consequences

- Logout and password changes revoke active sessions immediately and deterministically.
- Management endpoints remain fully functional even if Redis restarts or is temporarily unavailable.
- Expired session rows are periodically pruned by the retention cleanup job.
