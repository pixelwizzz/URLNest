/**
 * Structured content, code examples, ADRs, and GSAP diagram scenarios
 * for the URLNest Documentation Portal (`/docs`).
 */

/** Single interactive step inside a GSAP-driven schematic scenario. */
export interface DiagramStep {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly activeNodes: readonly string[];
  readonly activeEdges: readonly string[];
  readonly packetPos: { readonly x: number; readonly y: number };
  readonly tone: "accent" | "success" | "warning" | "danger";
}

/** Switchable scenario inside a diagram plate. */
export interface DiagramScenario {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly steps: readonly DiagramStep[];
}

/** Complete diagram specification pairing metadata with scenarios. */
export interface DiagramSpec {
  readonly id: "redirect" | "pipeline" | "architecture" | "invalidation";
  readonly title: string;
  readonly subtitle: string;
  readonly scenarios: readonly DiagramScenario[];
}

/** Structured documentation section rendered in `/docs`. */
export interface DocSection {
  readonly id: string;
  readonly order: string;
  readonly category: "How to Use" | "How It Is Built";
  readonly title: string;
  readonly summary: string;
  readonly readTime: string;
  readonly headings: readonly { readonly id: string; readonly label: string }[];
  readonly diagramId?: DiagramSpec["id"];
}

export const DIAGRAM_SPECS: Record<DiagramSpec["id"], DiagramSpec> = {
  redirect: {
    id: "redirect",
    title: "Redirect Engine & Cache-Aside Path",
    subtitle: "GET /:code resolution across Fastify, Redis (50ms timeout), and PostgreSQL 17",
    scenarios: [
      {
        id: "hit",
        label: "Cache Hit (302)",
        summary: "Fastest path: Redis serves the cached active link without touching PostgreSQL.",
        steps: [
          {
            id: "hit-1",
            title: "Visitor requests GET /:code",
            detail: "Fastify matches /:code after reserved routes (/api, /app, /docs, /health).",
            activeNodes: ["visitor", "api"],
            activeEdges: ["e-visitor-api"],
            packetPos: { x: 185, y: 112 },
            tone: "accent",
          },
          {
            id: "hit-2",
            title: "Redis GET urlnest:url:{code}",
            detail:
              "Non-blocking lookup with a 50ms timeout returns {urlId, originalUrl, expiresAt, state}.",
            activeNodes: ["api", "redis"],
            activeEdges: ["e-api-redis"],
            packetPos: { x: 430, y: 74 },
            tone: "success",
          },
          {
            id: "hit-3",
            title: "Validate expiry & XADD click event",
            detail:
              "expiresAt is checked on every hit. GET requests push a v1 click event to urlnest:clicks (HEAD skips analytics).",
            activeNodes: ["api", "stream"],
            activeEdges: ["e-api-stream"],
            packetPos: { x: 430, y: 232 },
            tone: "success",
          },
          {
            id: "hit-4",
            title: "Return 302 Location + no-store",
            detail:
              "Responds HTTP 302 with Cache-Control: private, no-store so browsers never cache stale targets.",
            activeNodes: ["api", "dest"],
            activeEdges: ["e-api-dest"],
            packetPos: { x: 675, y: 112 },
            tone: "success",
          },
        ],
      },
      {
        id: "miss",
        label: "Cache Miss → DB Fill",
        summary: "Cold code falls back to PostgreSQL and populates Redis with SET NX.",
        steps: [
          {
            id: "miss-1",
            title: "Visitor requests GET /:code",
            detail: "Request enters Fastify redirect controller with correlation request ID.",
            activeNodes: ["visitor", "api"],
            activeEdges: ["e-visitor-api"],
            packetPos: { x: 185, y: 112 },
            tone: "accent",
          },
          {
            id: "miss-2",
            title: "Redis returns nil (cache miss)",
            detail: "Key urlnest:url:{code} is absent or evicted under volatile-lru.",
            activeNodes: ["api", "redis"],
            activeEdges: ["e-api-redis"],
            packetPos: { x: 430, y: 74 },
            tone: "warning",
          },
          {
            id: "miss-3",
            title: "Fallback SELECT in PostgreSQL",
            detail:
              "Queries urls table by case-sensitive short_code; checks deleted_at, is_active, and expires_at.",
            activeNodes: ["api", "pg"],
            activeEdges: ["e-api-pg"],
            packetPos: { x: 430, y: 154 },
            tone: "accent",
          },
          {
            id: "miss-4",
            title: "SET NX fill + XADD + 302 Found",
            detail:
              "Writes cache using SET NX (1h TTL or time-to-expiry) so concurrent invalidations are never overwritten, then emits click event and redirects.",
            activeNodes: ["api", "redis", "stream", "dest"],
            activeEdges: ["e-api-redis", "e-api-stream", "e-api-dest"],
            packetPos: { x: 675, y: 112 },
            tone: "success",
          },
        ],
      },
      {
        id: "unknown",
        label: "Unknown Code (404)",
        summary: "Missing codes are negative-cached for 60s to shield PostgreSQL from 404 floods.",
        steps: [
          {
            id: "unk-1",
            title: "Malformed or unknown /:code",
            detail:
              "Codes failing Base62/alias regex short-circuit immediately with 404 without hitting Redis or Postgres.",
            activeNodes: ["visitor", "api"],
            activeEdges: ["e-visitor-api"],
            packetPos: { x: 185, y: 112 },
            tone: "warning",
          },
          {
            id: "unk-2",
            title: "Cache miss → Postgres 0 rows",
            detail:
              "Valid-format unknown code checks Redis, queries PostgreSQL, and finds no active row.",
            activeNodes: ["api", "pg"],
            activeEdges: ["e-api-pg"],
            packetPos: { x: 430, y: 154 },
            tone: "danger",
          },
          {
            id: "unk-3",
            title: "Negative-cache {state:'missing'} (60s)",
            detail:
              "Stores a 60s negative marker via SET NX and returns HTTP 404 Not Found without publishing a click event.",
            activeNodes: ["api", "redis", "dest"],
            activeEdges: ["e-api-redis", "e-api-dest"],
            packetPos: { x: 675, y: 112 },
            tone: "danger",
          },
        ],
      },
      {
        id: "redis-down",
        label: "Redis Down (Degraded)",
        summary: "Redirects keep working via PostgreSQL even when Redis is unreachable.",
        steps: [
          {
            id: "rd-1",
            title: "Redis timeout (50ms) / disconnected",
            detail:
              "Fail-fast Redis client refuses to queue offline commands; redirect skips cache immediately.",
            activeNodes: ["api", "redis"],
            activeEdges: ["e-api-redis"],
            packetPos: { x: 430, y: 74 },
            tone: "danger",
          },
          {
            id: "rd-2",
            title: "Direct PostgreSQL read",
            detail:
              "API reads the authoritative row from PostgreSQL; /health/ready reports 200 degraded.",
            activeNodes: ["api", "pg"],
            activeEdges: ["e-api-pg"],
            packetPos: { x: 430, y: 154 },
            tone: "warning",
          },
          {
            id: "rd-3",
            title: "Redirect succeeds; click event dropped",
            detail:
              "Visitor still gets HTTP 302 with minimal latency rather than failing the redirect.",
            activeNodes: ["api", "dest"],
            activeEdges: ["e-api-dest"],
            packetPos: { x: 675, y: 112 },
            tone: "success",
          },
        ],
      },
    ],
  },

  pipeline: {
    id: "pipeline",
    title: "Asynchronous Analytics Pipeline",
    subtitle:
      "Privacy-first event construction, Redis Streams consumer group, and idempotent SQL writes",
    scenarios: [
      {
        id: "happy",
        label: "Success (XADD → XACK)",
        summary: "Normal asynchronous ingestion from edge click to PostgreSQL daily aggregates.",
        steps: [
          {
            id: "pip-1",
            title: "API builds privacy-safe event",
            detail:
              "GeoIP country lookup runs in memory, raw IP is discarded, un_vid cookie is HMAC-SHA256 hashed, and referrer is trimmed to host.",
            activeNodes: ["edge", "stream"],
            activeEdges: ["e-edge-stream"],
            packetPos: { x: 225, y: 130 },
            tone: "accent",
          },
          {
            id: "pip-2",
            title: "Worker batch XREADGROUP",
            detail:
              "Background worker reads from stream urlnest:clicks under consumer group 'analytics' and validates against shared Zod schema.",
            activeNodes: ["stream", "worker"],
            activeEdges: ["e-stream-worker"],
            packetPos: { x: 430, y: 130 },
            tone: "accent",
          },
          {
            id: "pip-3",
            title: "Single SQL transaction + aggregates",
            detail:
              "Inserts into click_events (ON CONFLICT (event_id) DO NOTHING). If a non-bot row inserted, upserts daily_analytics, daily_dimension_analytics, and daily_visitors.",
            activeNodes: ["worker", "db"],
            activeEdges: ["e-worker-db"],
            packetPos: { x: 645, y: 95 },
            tone: "success",
          },
          {
            id: "pip-4",
            title: "XACK after commit",
            detail:
              "Worker acknowledges the stream ID only after PostgreSQL commits, guaranteeing at-least-once delivery.",
            activeNodes: ["worker", "stream"],
            activeEdges: ["e-stream-worker"],
            packetPos: { x: 430, y: 130 },
            tone: "success",
          },
        ],
      },
      {
        id: "duplicate",
        label: "Duplicate Redelivery",
        summary: "Crash between SQL COMMIT and XACK never double-counts clicks or aggregates.",
        steps: [
          {
            id: "dup-1",
            title: "Crash before XACK leaves message PEL",
            detail:
              "Message remains in Redis pending entries list even though PostgreSQL already committed event_id.",
            activeNodes: ["stream", "worker"],
            activeEdges: ["e-stream-worker"],
            packetPos: { x: 430, y: 130 },
            tone: "warning",
          },
          {
            id: "dup-2",
            title: "Worker reclaims and replays event",
            detail: "XAUTOCLAIM hands the unacknowledged entry back to an active worker.",
            activeNodes: ["worker", "db"],
            activeEdges: ["e-worker-db"],
            packetPos: { x: 645, y: 95 },
            tone: "warning",
          },
          {
            id: "dup-3",
            title: "ON CONFLICT (event_id) DO NOTHING",
            detail:
              "RETURNING id yields zero rows; aggregate upserts are skipped completely, then XACK clears the PEL.",
            activeNodes: ["db", "worker"],
            activeEdges: ["e-worker-db"],
            packetPos: { x: 645, y: 95 },
            tone: "success",
          },
        ],
      },
      {
        id: "dlq",
        label: "Worker Reclaim & DLQ",
        summary:
          "Poison payloads exceeding 5 deliveries move to urlnest:clicks:dlq; DB outages pause instead.",
        steps: [
          {
            id: "dlq-1",
            title: "Idle message > 60s reclaimed",
            detail:
              "XAUTOCLAIM recovers pending messages stalled longer than 60s and checks delivery count.",
            activeNodes: ["stream", "worker"],
            activeEdges: ["e-stream-worker"],
            packetPos: { x: 430, y: 130 },
            tone: "warning",
          },
          {
            id: "dlq-2",
            title: "Invalid schema or >5 deliveries",
            detail:
              "Malformed events or poison pills that fail 5 times route to urlnest:clicks:dlq and get XACK'd from main stream.",
            activeNodes: ["worker", "dlq"],
            activeEdges: ["e-worker-dlq"],
            packetPos: { x: 645, y: 215 },
            tone: "danger",
          },
          {
            id: "dlq-3",
            title: "Infra outage backoff (max 30s)",
            detail:
              "If PostgreSQL is unreachable, the worker pauses with exponential backoff so healthy events never pollute the DLQ.",
            activeNodes: ["worker", "db"],
            activeEdges: ["e-worker-db"],
            packetPos: { x: 495, y: 130 },
            tone: "accent",
          },
        ],
      },
    ],
  },

  architecture: {
    id: "architecture",
    title: "Modular Monolith, Supervisor & Trust Boundaries",
    subtitle:
      "Three Docker services, single-image process supervision under tini, and network isolation",
    scenarios: [
      {
        id: "steady",
        label: "Steady State",
        summary:
          "Only port 3000 is exposed; PostgreSQL and Redis stay isolated on the internal bridge.",
        steps: [
          {
            id: "arch-1",
            title: "Reverse proxy terminates TLS",
            detail:
              "Caddy/Nginx/Traefik forwards HTTP to 127.0.0.1:3000; TRUST_PROXY restricts X-Forwarded-For trust.",
            activeNodes: ["proxy", "supervisor"],
            activeEdges: ["e-proxy-app"],
            packetPos: { x: 210, y: 135 },
            tone: "accent",
          },
          {
            id: "arch-2",
            title: "tini → Supervisor → API + Worker",
            detail:
              "Migrations run under a PostgreSQL advisory lock first; then supervisor spawns API (Fastify + static SPA) and Worker.",
            activeNodes: ["supervisor", "apiProc", "workerProc"],
            activeEdges: ["e-sup-api", "e-sup-worker"],
            packetPos: { x: 420, y: 135 },
            tone: "success",
          },
          {
            id: "arch-3",
            title: "Private DB & Redis volumes",
            detail:
              "PostgreSQL 17 and Redis 8 (AOF everysec, volatile-lru) bind zero host ports and persist via named volumes.",
            activeNodes: ["apiProc", "workerProc", "pgSvc", "redisSvc"],
            activeEdges: ["e-app-pg", "e-app-redis"],
            packetPos: { x: 660, y: 135 },
            tone: "success",
          },
        ],
      },
      {
        id: "watchdog",
        label: "Heartbeat Watchdog",
        summary:
          "If the worker stalls while Redis is healthy, the supervisor halts the container cleanly.",
        steps: [
          {
            id: "wd-1",
            title: "Worker writes heartbeat every 10s",
            detail: "Updates Redis key urlnest:worker:heartbeat with a 30s TTL.",
            activeNodes: ["workerProc", "redisSvc"],
            activeEdges: ["e-app-redis"],
            packetPos: { x: 660, y: 195 },
            tone: "success",
          },
          {
            id: "wd-2",
            title: "Heartbeat expires while Redis is up",
            detail:
              "Supervisor detects missing heartbeat (>30s) while Redis ping succeeds, distinguishing a hung worker from a Redis outage.",
            activeNodes: ["supervisor", "workerProc"],
            activeEdges: ["e-sup-worker"],
            packetPos: { x: 420, y: 195 },
            tone: "danger",
          },
          {
            id: "wd-3",
            title: "Supervisor drains & exits non-zero",
            detail:
              "Stops API gracefully (20s timeout), exits non-zero, and Docker Compose restart: unless-stopped brings up a clean instance.",
            activeNodes: ["supervisor", "apiProc"],
            activeEdges: ["e-sup-api"],
            packetPos: { x: 320, y: 135 },
            tone: "warning",
          },
        ],
      },
    ],
  },

  invalidation: {
    id: "invalidation",
    title: "Base62 Encoding & Cache Invalidation Race",
    subtitle: "Deterministic short-code generation from ID >= 100000 and race-free cache updates",
    scenarios: [
      {
        id: "create",
        label: "Base62 Creation",
        summary: "Database sequence starts at 100,000 so auto-codes are at least 3 characters.",
        steps: [
          {
            id: "inv-1",
            title: "Admin POST /api/v1/urls",
            detail:
              "Validated with session cookie, X-CSRF-Token, Origin check, and SSRF-safe URL rules (no target fetching).",
            activeNodes: ["admin", "seq"],
            activeEdges: ["e-admin-seq"],
            packetPos: { x: 205, y: 95 },
            tone: "accent",
          },
          {
            id: "inv-2",
            title: "nextval('urls_id_seq') → Base62",
            detail:
              "Encodes ID >= 100000 with 0-9A-Za-z. Retries up to 5 times if generated code collides with an earlier alias or reserved word.",
            activeNodes: ["seq", "pgStore"],
            activeEdges: ["e-seq-pg"],
            packetPos: { x: 430, y: 95 },
            tone: "success",
          },
          {
            id: "inv-3",
            title: "Clear any negative cache entry",
            detail:
              "Deletes any prior {state:'missing'} Redis marker for the new code and returns 201 Created.",
            activeNodes: ["pgStore", "redisMarker"],
            activeEdges: ["e-pg-redis"],
            packetPos: { x: 655, y: 95 },
            tone: "success",
          },
        ],
      },
      {
        id: "race",
        label: "Edit Invalidation Race",
        summary: "Prevents concurrent readers from writing stale destination URLs back into Redis.",
        steps: [
          {
            id: "race-1",
            title: "1. Commit update in PostgreSQL",
            detail: "PATCH /api/v1/urls/:id commits new originalUrl, isActive, or expiresAt first.",
            activeNodes: ["admin", "pgStore"],
            activeEdges: ["e-seq-pg"],
            packetPos: { x: 430, y: 95 },
            tone: "accent",
          },
          {
            id: "race-2",
            title: "2. Write {state:'invalidated'} (5s TTL)",
            detail: "Overwrites urlnest:url:{code} with an invalidated marker instead of just DEL.",
            activeNodes: ["pgStore", "redisMarker"],
            activeEdges: ["e-pg-redis"],
            packetPos: { x: 655, y: 95 },
            tone: "warning",
          },
          {
            id: "race-3",
            title: "3. SET NX blocks stale cache fills",
            detail:
              "An in-flight reader holding old DB state runs SET NX, which fails because the 5s marker exists. New readers query PostgreSQL directly until the marker expires.",
            activeNodes: ["reader", "redisMarker"],
            activeEdges: ["e-reader-redis"],
            packetPos: { x: 540, y: 195 },
            tone: "success",
          },
        ],
      },
    ],
  },
};

export const DOC_SECTIONS: readonly DocSection[] = [
  {
    id: "getting-started",
    order: "01",
    category: "How to Use",
    title: "Getting Started & Docker Deployment",
    summary:
      "Deploy the 3-container stack (URLNest app, PostgreSQL 17, Redis 8) and complete first-run administrator setup.",
    readTime: "3 min",
    headings: [
      { id: "stack-requirements", label: "Requirements & Compose stack" },
      { id: "first-run-setup", label: "First-run setup token" },
      { id: "health-probes", label: "Liveness & readiness probes" },
    ],
  },
  {
    id: "using-urlnest",
    order: "02",
    category: "How to Use",
    title: "Creating Links, Aliases & Analytics",
    summary:
      "Shorten URLs from the dashboard or API, trace redirect hops, configure retention windows, and back up PostgreSQL.",
    readTime: "4 min",
    headings: [
      { id: "dashboard-workflow", label: "Dashboard & Route Trace" },
      { id: "api-and-csrf", label: "Management API & CSRF" },
      { id: "backup-restore", label: "Backup & restore workflow" },
    ],
  },
  {
    id: "redirect-flow",
    order: "03",
    category: "How It Is Built",
    title: "Redirect Engine & Cache-Aside",
    summary:
      "How GET /:code serves sub-millisecond 302 redirects using a 50ms fail-fast Redis cache and PostgreSQL fallback.",
    readTime: "4 min",
    headings: [
      { id: "redirect-diagram", label: "Interactive redirect schematic" },
      { id: "status-semantics", label: "HTTP 302, 404, 410 & 503 rules" },
    ],
    diagramId: "redirect",
  },
  {
    id: "analytics-pipeline",
    order: "04",
    category: "How It Is Built",
    title: "Async Analytics & Privacy Pipeline",
    summary:
      "Decoupled click ingestion over Redis Streams with idempotent SQL writes, dead-letter isolation, and zero stored IPs.",
    readTime: "5 min",
    headings: [
      { id: "pipeline-diagram", label: "Interactive pipeline schematic" },
      { id: "privacy-model", label: "IP-free visitor estimation" },
    ],
    diagramId: "pipeline",
  },
  {
    id: "system-architecture",
    order: "05",
    category: "How It Is Built",
    title: "Modular Monolith & Supervisor",
    summary:
      "One container image running API and worker processes under tini, with advisory-lock migrations and heartbeat supervision.",
    readTime: "4 min",
    headings: [
      { id: "architecture-diagram", label: "Interactive container schematic" },
      { id: "module-boundaries", label: "Codebase module boundaries" },
    ],
    diagramId: "architecture",
  },
  {
    id: "data-model-security",
    order: "06",
    category: "How It Is Built",
    title: "Base62 IDs, Cache Races & ADRs",
    summary:
      "Base62 sequence encoding, SET NX invalidation race prevention, PostgreSQL schema design, and Architecture Decision Records.",
    readTime: "5 min",
    headings: [
      { id: "invalidation-diagram", label: "Interactive Base62 & race schematic" },
      { id: "adr-index", label: "Architecture Decision Records (001–011)" },
    ],
    diagramId: "invalidation",
  },
];

export const ADR_LIST = [
  { id: "ADR-001", title: "Node.js 24 LTS and strict TypeScript modular monolith" },
  { id: "ADR-002", title: "PostgreSQL 17 as authoritative source of truth" },
  { id: "ADR-003", title: "Redis 8 cache-aside with 50ms timeout and volatile-lru" },
  { id: "ADR-004", title: "Redis Streams (urlnest:clicks) for decoupled analytics" },
  { id: "ADR-005", title: "Base62 short codes from sequence ID >= 100000" },
  { id: "ADR-006", title: "HTTP 302 redirects with Cache-Control: private, no-store" },
  { id: "ADR-007", title: "Three-service Docker Compose deployment" },
  { id: "ADR-008", title: "Single-administrator access protected by SETUP_TOKEN" },
  { id: "ADR-009", title: "Combined application image with Node supervisor under tini" },
  { id: "ADR-010", title: "Sessions stored in PostgreSQL (SHA-256 token hash)" },
  { id: "ADR-011", title: "Privacy-preserving visitor estimation via HMAC-SHA256 cookie" },
] as const;
