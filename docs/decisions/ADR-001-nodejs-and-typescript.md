# ADR-001: Node.js and TypeScript for the Backend

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

URLNest needs an API server, a background analytics worker, and a shared validation/contract layer that can also be imported by the React frontend. The stack should keep infrastructure simple for a single-team/self-hosted project while preventing runtime contract drift between frontend, API, and worker.

## Alternatives

1. **Go or Rust backend with separate TypeScript frontend:** strong raw throughput and single binary, but duplicates validation schemas, types, and developer tooling across two languages.
2. **Python (FastAPI) backend with TypeScript frontend:** mature ecosystem, but splits types/schemas between Pydantic and TypeScript and requires maintaining two runtimes inside the application container.
3. **Node.js (current LTS) with strict TypeScript and Fastify:** single language across backend, worker, and frontend; shares Zod schemas and inferred types directly through a workspace package; low operational overhead.

## Decision

Use Node.js (current LTS, Node 24) with strict TypeScript (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Fastify for HTTP routing, and Zod for runtime validation across API, worker, and frontend via a shared workspace package.

## Consequences

- Validation rules, API contracts, and stream event schemas are defined once in `shared/` and reused everywhere.
- Single runtime (`node`) runs both API and worker processes inside the application container.
- CPU-heavy work must remain minimal on the API event loop; GeoIP lookups use local memory-mapped/in-process readers and analytics writes run asynchronously in the worker.
