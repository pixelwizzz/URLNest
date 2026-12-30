# ADR-005: Base62 from Database IDs (Including the Enumeration Trade-Off)

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

Auto-generated short codes must be compact, URL-safe, case-sensitive, deterministic without expensive random collision loops, and never collide with reserved application routes (`/api`, `/app`, `/docs`, etc.) or existing custom aliases.

## Alternatives

1. **Random alphanumeric strings (e.g., `nanoid`):** non-sequential and harder to guess, but requires random generation plus collision checking across growing keyspaces and carries no natural ordering.
2. **Cryptographic hash prefix of the URL:** leaks whether two users shortened the same URL and still risks prefix collisions.
3. **Base62 encoding of a PostgreSQL sequence (`nextval`) starting at `100000`:** guarantees uniqueness, produces codes of at least 3 characters (`0-9A-Za-z`), and uses a bounded retry loop (up to 5 times) if a generated code matches a reserved word or prior custom alias.

## Decision

Generate short codes by Base62-encoding a PostgreSQL `bigint` sequence starting at `100000`, using the 62-character alphabet `0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz`. Custom aliases (3-32 characters from `A-Za-z0-9_-`, excluding reserved routes) are supported alongside generated codes, and soft-deleted codes are never reused.

## Consequences

- **Trade-off accepted:** sequential IDs mean anyone can enumerate neighbouring short codes. URLNest documents clearly that short links must not be used as secret capability URLs.
- Zero coordination overhead and guaranteed short codes starting at 3 characters.
- `BigInt` arithmetic is used in encoding/decoding so IDs safely scale beyond `Number.MAX_SAFE_INTEGER`.
