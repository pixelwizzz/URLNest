/**
 * Vector architectural schematics aligned with URLNest's Mineral Pine & True Graphite
 * system: smooth rounded geometry (`rx=10/14`), semantic `--dd-*` tokens, tone-matched
 * arrowheads, keyboard-focusable nodes, and crisp GSAP packet/node hooks.
 */

import type { KeyboardEvent } from "react";
import type { DiagramSpec, DiagramStep } from "../docs-data.js";

/** Props accepted by SchematicSvg. */
interface SchematicSvgProps {
  readonly specId: DiagramSpec["id"];
  readonly activeStep: DiagramStep;
  readonly onSelectNode?: (nodeId: string) => void;
}

const MARKER_TONES = [
  { key: "idle", fill: "var(--dd-rule-solid)" },
  { key: "accent", fill: "var(--dd-accent)" },
  { key: "success", fill: "var(--dd-success)" },
  { key: "warning", fill: "var(--dd-warning)" },
  { key: "danger", fill: "var(--dd-danger)" },
] as const;

/** Maps a semantic step tone to its CSS variable stroke/fill color. */
function toneColor(tone: DiagramStep["tone"]): string {
  switch (tone) {
    case "success":
      return "var(--dd-success)";
    case "warning":
      return "var(--dd-warning)";
    case "danger":
      return "var(--dd-danger)";
    default:
      return "var(--dd-accent)";
  }
}

/** Resolves semantic stroke and fill colors for a node based on active step state. */
function nodePalette(
  nodeId: string,
  step: DiagramStep,
): { fill: string; stroke: string; strokeWidth: number } {
  if (!step.activeNodes.includes(nodeId)) {
    return {
      fill: "var(--dd-paper)",
      stroke: "var(--dd-rule-solid)",
      strokeWidth: 1.25,
    };
  }
  switch (step.tone) {
    case "success":
      return { fill: "var(--dd-success-tint)", stroke: "var(--dd-success)", strokeWidth: 2 };
    case "warning":
      return { fill: "var(--dd-warning-tint)", stroke: "var(--dd-warning)", strokeWidth: 2 };
    case "danger":
      return { fill: "var(--dd-danger-tint)", stroke: "var(--dd-danger)", strokeWidth: 2 };
    default:
      return { fill: "var(--dd-accent-tint)", stroke: "var(--dd-accent)", strokeWidth: 2 };
  }
}

/** Resolves edge stroke color, emphasis, and matched arrowhead marker URL. */
function edgeStyle(
  edgeId: string,
  prefix: string,
  step: DiagramStep,
): { stroke: string; strokeWidth: number; opacity: number; markerEnd: string } {
  if (!step.activeEdges.includes(edgeId)) {
    return {
      stroke: "var(--dd-rule-solid)",
      strokeWidth: 1.4,
      opacity: 0.88,
      markerEnd: `url(#arrow-${prefix}-idle)`,
    };
  }
  return {
    stroke: toneColor(step.tone),
    strokeWidth: 2.35,
    opacity: 1,
    markerEnd: `url(#arrow-${prefix}-${step.tone})`,
  };
}

/** Shared tone-matched arrowhead defs for a schematic. */
function DiagramMarkers({ prefix }: { readonly prefix: string }) {
  return (
    <defs>
      {MARKER_TONES.map((m) => (
        <marker
          key={m.key}
          id={`arrow-${prefix}-${m.key}`}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill={m.fill} />
        </marker>
      ))}
    </defs>
  );
}

/** Builds interactive accessibility props for a schematic node. */
function nodeInteractiveProps(nodeId: string, label: string, onSelectNode?: (id: string) => void) {
  return {
    "data-node-id": nodeId,
    className: "diagram-node-interactive",
    role: "button" as const,
    tabIndex: 0,
    "aria-label": `Jump to ${label} step`,
    onClick: () => onSelectNode?.(nodeId),
    onKeyDown: (e: KeyboardEvent<SVGGElement>) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelectNode?.(nodeId);
      }
    },
  };
}

/** Renders the vector SVG matching the active schematic ID. */
export function SchematicSvg({ specId, activeStep, onSelectNode }: SchematicSvgProps) {
  const packetFill = toneColor(activeStep.tone);

  if (specId === "redirect") {
    const nVisitor = nodePalette("visitor", activeStep);
    const nApi = nodePalette("api", activeStep);
    const nRedis = nodePalette("redis", activeStep);
    const nPg = nodePalette("pg", activeStep);
    const nStream = nodePalette("stream", activeStep);
    const nDest = nodePalette("dest", activeStep);

    const eVA = edgeStyle("e-visitor-api", "redirect", activeStep);
    const eAR = edgeStyle("e-api-redis", "redirect", activeStep);
    const eAP = edgeStyle("e-api-pg", "redirect", activeStep);
    const eAS = edgeStyle("e-api-stream", "redirect", activeStep);
    const eAD = edgeStyle("e-api-dest", "redirect", activeStep);

    return (
      <svg
        className="diagram-svg"
        viewBox="0 0 760 290"
        role="img"
        aria-label="Redirect and cache-aside architectural diagram"
      >
        <DiagramMarkers prefix="redirect" />

        <rect
          x="210"
          y="14"
          width="368"
          height="262"
          rx="14"
          fill="var(--dd-paper-2)"
          fillOpacity="0.45"
          stroke="var(--dd-rule)"
          strokeDasharray="4 4"
        />
        <text x="224" y="34" fontSize="13" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          REQUEST PATH BOUNDARY (NON-BLOCKING)
        </text>

        <path
          data-edge-id="e-visitor-api"
          d="M 152 114 L 222 114"
          fill="none"
          stroke={eVA.stroke}
          strokeWidth={eVA.strokeWidth}
          opacity={eVA.opacity}
          markerEnd={eVA.markerEnd}
        />
        <path
          data-edge-id="e-api-redis"
          d="M 360 94 L 424 72"
          fill="none"
          stroke={eAR.stroke}
          strokeWidth={eAR.strokeWidth}
          opacity={eAR.opacity}
          markerEnd={eAR.markerEnd}
        />
        <path
          data-edge-id="e-api-pg"
          d="M 360 124 L 424 150"
          fill="none"
          stroke={eAP.stroke}
          strokeWidth={eAP.strokeWidth}
          opacity={eAP.opacity}
          markerEnd={eAP.markerEnd}
        />
        <path
          data-edge-id="e-api-stream"
          d="M 315 152 L 424 232"
          fill="none"
          stroke={eAS.stroke}
          strokeWidth={eAS.strokeWidth}
          opacity={eAS.opacity}
          strokeDasharray="5 3"
          markerEnd={eAS.markerEnd}
        />
        <path
          data-edge-id="e-api-dest"
          d="M 360 114 L 604 114"
          fill="none"
          stroke={eAD.stroke}
          strokeWidth={eAD.strokeWidth}
          opacity={eAD.opacity}
          markerEnd={eAD.markerEnd}
        />

        <text x="160" y="102" fontSize="12" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          GET /:code
        </text>
        <text x="372" y="68" fontSize="12" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          50ms
        </text>
        <text x="372" y="158" fontSize="12" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          miss
        </text>
        <text x="322" y="216" fontSize="12" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          async XADD
        </text>

        <g {...nodeInteractiveProps("visitor", "Visitor", onSelectNode)}>
          <rect
            x="20"
            y="80"
            width="132"
            height="68"
            rx="10"
            fill={nVisitor.fill}
            stroke={nVisitor.stroke}
            strokeWidth={nVisitor.strokeWidth}
          />
          <text x="32" y="102" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            CLIENT
          </text>
          <text x="32" y="122" fontSize="14" fontWeight="700" fill="var(--dd-ink)">
            Visitor
          </text>
          <text x="32" y="138" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            GET / HEAD
          </text>
        </g>

        <g {...nodeInteractiveProps("api", "API Process", onSelectNode)}>
          <rect
            x="226"
            y="76"
            width="134"
            height="76"
            rx="10"
            fill={nApi.fill}
            stroke={nApi.stroke}
            strokeWidth={nApi.strokeWidth}
          />
          <text x="238" y="98" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            FASTIFY
          </text>
          <text x="238" y="118" fontSize="14" fontWeight="700" fill="var(--dd-ink)">
            API Process
          </text>
          <text x="238" y="136" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            Redirect ctrl
          </text>
        </g>

        <g {...nodeInteractiveProps("redis", "Redis 8", onSelectNode)}>
          <rect
            x="428"
            y="44"
            width="136"
            height="60"
            rx="10"
            fill={nRedis.fill}
            stroke={nRedis.stroke}
            strokeWidth={nRedis.strokeWidth}
          />
          <text x="440" y="64" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            CACHE-ASIDE
          </text>
          <text x="440" y="83" fontSize="13.5" fontWeight="700" fill="var(--dd-ink)">
            Redis 8
          </text>
          <text x="440" y="98" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            urlnest:url:*
          </text>
        </g>

        <g {...nodeInteractiveProps("pg", "PostgreSQL 17", onSelectNode)}>
          <rect
            x="428"
            y="120"
            width="136"
            height="60"
            rx="10"
            fill={nPg.fill}
            stroke={nPg.stroke}
            strokeWidth={nPg.strokeWidth}
          />
          <text x="440" y="140" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            SOURCE
          </text>
          <text x="440" y="159" fontSize="13.5" fontWeight="700" fill="var(--dd-ink)">
            PostgreSQL 17
          </text>
          <text x="440" y="174" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            urls table
          </text>
        </g>

        <g {...nodeInteractiveProps("stream", "urlnest:clicks stream", onSelectNode)}>
          <rect
            x="428"
            y="198"
            width="136"
            height="60"
            rx="10"
            fill={nStream.fill}
            stroke={nStream.stroke}
            strokeWidth={nStream.strokeWidth}
          />
          <text x="440" y="218" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            STREAM BUFFER
          </text>
          <text x="440" y="237" fontSize="13.5" fontWeight="700" fill="var(--dd-ink)">
            urlnest:clicks
          </text>
          <text x="440" y="252" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            MAXLEN ~100k
          </text>
        </g>

        <g {...nodeInteractiveProps("dest", "HTTP Response", onSelectNode)}>
          <rect
            x="608"
            y="80"
            width="132"
            height="68"
            rx="10"
            fill={nDest.fill}
            stroke={nDest.stroke}
            strokeWidth={nDest.strokeWidth}
          />
          <text x="620" y="102" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            RESPONSE
          </text>
          <text x="620" y="122" fontSize="14" fontWeight="700" fill="var(--dd-ink)">
            302 / 404 / 410
          </text>
          <text x="620" y="138" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            no-store
          </text>
        </g>

        <g data-packet="true" style={{ pointerEvents: "none" }}>
          <circle r="10" fill={packetFill} fillOpacity="0.24" />
          <circle r="5.5" fill={packetFill} stroke="var(--dd-paper)" strokeWidth="1.5" />
        </g>
      </svg>
    );
  }

  if (specId === "pipeline") {
    const nEdge = nodePalette("edge", activeStep);
    const nStream = nodePalette("stream", activeStep);
    const nWorker = nodePalette("worker", activeStep);
    const nDb = nodePalette("db", activeStep);
    const nDlq = nodePalette("dlq", activeStep);

    const eES = edgeStyle("e-edge-stream", "pipe", activeStep);
    const eSW = edgeStyle("e-stream-worker", "pipe", activeStep);
    const eWD = edgeStyle("e-worker-db", "pipe", activeStep);
    const eWDlq = edgeStyle("e-worker-dlq", "pipe", activeStep);

    return (
      <svg
        className="diagram-svg"
        viewBox="0 0 760 280"
        role="img"
        aria-label="Asynchronous click analytics pipeline diagram"
      >
        <DiagramMarkers prefix="pipe" />

        <rect
          x="18"
          y="16"
          width="724"
          height="246"
          rx="14"
          fill="var(--dd-paper-2)"
          fillOpacity="0.35"
          stroke="var(--dd-rule)"
          strokeDasharray="4 4"
        />
        <text x="32" y="38" fontSize="13" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          ASYNC CLICK PIPELINE · ZERO RAW IP RETENTION
        </text>

        <path
          data-edge-id="e-edge-stream"
          d="M 164 130 L 222 130"
          fill="none"
          stroke={eES.stroke}
          strokeWidth={eES.strokeWidth}
          opacity={eES.opacity}
          markerEnd={eES.markerEnd}
        />
        <path
          data-edge-id="e-stream-worker"
          d="M 364 130 L 424 130"
          fill="none"
          stroke={eSW.stroke}
          strokeWidth={eSW.strokeWidth}
          opacity={eSW.opacity}
          markerEnd={eSW.markerEnd}
        />
        <path
          data-edge-id="e-worker-db"
          d="M 564 114 L 602 92"
          fill="none"
          stroke={eWD.stroke}
          strokeWidth={eWD.strokeWidth}
          opacity={eWD.opacity}
          markerEnd={eWD.markerEnd}
        />
        <path
          data-edge-id="e-worker-dlq"
          d="M 564 152 L 602 204"
          fill="none"
          stroke={eWDlq.stroke}
          strokeWidth={eWDlq.strokeWidth}
          opacity={eWDlq.opacity}
          strokeDasharray="4 3"
          markerEnd={eWDlq.markerEnd}
        />

        <text x="170" y="118" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          XADD
        </text>
        <text x="366" y="118" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          XREADGROUP
        </text>
        <text x="562" y="88" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          TX
        </text>
        <text x="562" y="192" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          &gt;5x
        </text>

        <g {...nodeInteractiveProps("edge", "API Edge Event Builder", onSelectNode)}>
          <rect
            x="30"
            y="90"
            width="134"
            height="80"
            rx="10"
            fill={nEdge.fill}
            stroke={nEdge.stroke}
            strokeWidth={nEdge.strokeWidth}
          />
          <text x="42" y="112" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            1. API EDGE
          </text>
          <text x="42" y="132" fontSize="13.5" fontWeight="700" fill="var(--dd-ink)">
            Event Builder
          </text>
          <text x="42" y="148" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            GeoIP + HMAC
          </text>
          <text x="42" y="162" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            Drop raw IP
          </text>
        </g>

        <g {...nodeInteractiveProps("stream", "Redis Stream", onSelectNode)}>
          <rect
            x="226"
            y="90"
            width="138"
            height="80"
            rx="10"
            fill={nStream.fill}
            stroke={nStream.stroke}
            strokeWidth={nStream.strokeWidth}
          />
          <text x="238" y="112" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            2. REDIS STREAM
          </text>
          <text x="238" y="132" fontSize="13.5" fontWeight="700" fill="var(--dd-ink)">
            urlnest:clicks
          </text>
          <text x="238" y="148" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            Group: analytics
          </text>
          <text x="238" y="162" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            XAUTOCLAIM 60s
          </text>
        </g>

        <g {...nodeInteractiveProps("worker", "Worker Click Processor", onSelectNode)}>
          <rect
            x="428"
            y="90"
            width="136"
            height="80"
            rx="10"
            fill={nWorker.fill}
            stroke={nWorker.stroke}
            strokeWidth={nWorker.strokeWidth}
          />
          <text x="440" y="112" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            3. WORKER
          </text>
          <text x="440" y="132" fontSize="13.5" fontWeight="700" fill="var(--dd-ink)">
            Click Processor
          </text>
          <text x="440" y="148" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            Zod + UA parse
          </text>
          <text x="440" y="162" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            XACK post-commit
          </text>
        </g>

        <g {...nodeInteractiveProps("db", "PostgreSQL Idempotent TX", onSelectNode)}>
          <rect
            x="606"
            y="50"
            width="124"
            height="78"
            rx="10"
            fill={nDb.fill}
            stroke={nDb.stroke}
            strokeWidth={nDb.strokeWidth}
          />
          <text x="618" y="72" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            4. POSTGRESQL
          </text>
          <text x="618" y="91" fontSize="13" fontWeight="700" fill="var(--dd-ink)">
            Idempotent TX
          </text>
          <text
            x="618"
            y="107"
            fontSize="10.5"
            fontFamily="var(--font-mono)"
            fill="var(--dd-muted)"
          >
            ON CONFLICT
          </text>
          <text
            x="618"
            y="121"
            fontSize="10.5"
            fontFamily="var(--font-mono)"
            fill="var(--dd-muted)"
          >
            DO NOTHING
          </text>
        </g>

        <g {...nodeInteractiveProps("dlq", "Dead Letter Stream", onSelectNode)}>
          <rect
            x="606"
            y="168"
            width="124"
            height="72"
            rx="10"
            fill={nDlq.fill}
            stroke={nDlq.stroke}
            strokeWidth={nDlq.strokeWidth}
          />
          <text x="618" y="188" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            DEAD LETTER
          </text>
          <text x="618" y="207" fontSize="13" fontWeight="700" fill="var(--dd-ink)">
            clicks:dlq
          </text>
          <text
            x="618"
            y="223"
            fontSize="10.5"
            fontFamily="var(--font-mono)"
            fill="var(--dd-muted)"
          >
            Bad schema only
          </text>
        </g>

        <g data-packet="true" style={{ pointerEvents: "none" }}>
          <circle r="10" fill={packetFill} fillOpacity="0.24" />
          <circle r="5.5" fill={packetFill} stroke="var(--dd-paper)" strokeWidth="1.5" />
        </g>
      </svg>
    );
  }

  if (specId === "architecture") {
    const nProxy = nodePalette("proxy", activeStep);
    const nSup = nodePalette("supervisor", activeStep);
    const nApi = nodePalette("apiProc", activeStep);
    const nWorker = nodePalette("workerProc", activeStep);
    const nPg = nodePalette("pgSvc", activeStep);
    const nRedis = nodePalette("redisSvc", activeStep);

    const ePA = edgeStyle("e-proxy-app", "arch", activeStep);
    const eSA = edgeStyle("e-sup-api", "arch", activeStep);
    const eSW = edgeStyle("e-sup-worker", "arch", activeStep);
    const eAP = edgeStyle("e-app-pg", "arch", activeStep);
    const eAR = edgeStyle("e-app-redis", "arch", activeStep);

    return (
      <svg
        className="diagram-svg"
        viewBox="0 0 760 290"
        role="img"
        aria-label="Three-service Docker and supervisor architecture diagram"
      >
        <DiagramMarkers prefix="arch" />

        <rect
          x="205"
          y="22"
          width="335"
          height="244"
          rx="14"
          fill="var(--dd-paper-2)"
          fillOpacity="0.45"
          stroke="var(--dd-rule-solid)"
        />
        <text x="219" y="42" fontSize="12" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          CONTAINER 1 · APP :3000
        </text>

        <rect
          x="572"
          y="22"
          width="168"
          height="244"
          rx="14"
          fill="var(--dd-paper-2)"
          fillOpacity="0.3"
          stroke="var(--dd-rule)"
          strokeDasharray="4 4"
        />
        <text x="584" y="42" fontSize="12" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          NO HOST PORTS
        </text>

        <path
          data-edge-id="e-proxy-app"
          d="M 164 135 L 222 135"
          fill="none"
          stroke={ePA.stroke}
          strokeWidth={ePA.strokeWidth}
          opacity={ePA.opacity}
          markerEnd={ePA.markerEnd}
        />
        <path
          data-edge-id="e-sup-api"
          d="M 332 114 L 382 95"
          fill="none"
          stroke={eSA.stroke}
          strokeWidth={eSA.strokeWidth}
          opacity={eSA.opacity}
          markerEnd={eSA.markerEnd}
        />
        <path
          data-edge-id="e-sup-worker"
          d="M 332 156 L 382 185"
          fill="none"
          stroke={eSW.stroke}
          strokeWidth={eSW.strokeWidth}
          opacity={eSW.opacity}
          markerEnd={eSW.markerEnd}
        />
        <path
          data-edge-id="e-app-pg"
          d="M 520 95 L 586 95"
          fill="none"
          stroke={eAP.stroke}
          strokeWidth={eAP.strokeWidth}
          opacity={eAP.opacity}
          markerEnd={eAP.markerEnd}
        />
        <path
          data-edge-id="e-app-redis"
          d="M 520 190 L 586 190"
          fill="none"
          stroke={eAR.stroke}
          strokeWidth={eAR.strokeWidth}
          opacity={eAR.opacity}
          markerEnd={eAR.markerEnd}
        />

        <g {...nodeInteractiveProps("proxy", "Reverse Proxy", onSelectNode)}>
          <rect
            x="20"
            y="96"
            width="144"
            height="78"
            rx="10"
            fill={nProxy.fill}
            stroke={nProxy.stroke}
            strokeWidth={nProxy.strokeWidth}
          />
          <text x="32" y="118" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            INGRESS
          </text>
          <text x="32" y="138" fontSize="13.5" fontWeight="700" fill="var(--dd-ink)">
            Reverse Proxy
          </text>
          <text x="32" y="156" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            TLS + TRUST_PROXY
          </text>
        </g>

        <g {...nodeInteractiveProps("supervisor", "Watchdog Supervisor", onSelectNode)}>
          <rect
            x="226"
            y="96"
            width="106"
            height="78"
            rx="10"
            fill={nSup.fill}
            stroke={nSup.stroke}
            strokeWidth={nSup.strokeWidth}
          />
          <text x="236" y="118" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            WATCHDOG
          </text>
          <text x="236" y="138" fontSize="13" fontWeight="700" fill="var(--dd-ink)">
            Supervisor
          </text>
          <text
            x="236"
            y="156"
            fontSize="10.5"
            fontFamily="var(--font-mono)"
            fill="var(--dd-muted)"
          >
            SIGTERM 20s
          </text>
        </g>

        <g {...nodeInteractiveProps("apiProc", "Fastify API + SPA", onSelectNode)}>
          <rect
            x="386"
            y="58"
            width="134"
            height="74"
            rx="10"
            fill={nApi.fill}
            stroke={nApi.stroke}
            strokeWidth={nApi.strokeWidth}
          />
          <text x="398" y="80" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            PROCESS A
          </text>
          <text x="398" y="99" fontSize="13.5" fontWeight="700" fill="var(--dd-ink)">
            API + SPA
          </text>
          <text x="398" y="117" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            Fastify :3000
          </text>
        </g>

        <g {...nodeInteractiveProps("workerProc", "Worker Process", onSelectNode)}>
          <rect
            x="386"
            y="156"
            width="134"
            height="74"
            rx="10"
            fill={nWorker.fill}
            stroke={nWorker.stroke}
            strokeWidth={nWorker.strokeWidth}
          />
          <text x="398" y="178" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            PROCESS B
          </text>
          <text x="398" y="197" fontSize="13.5" fontWeight="700" fill="var(--dd-ink)">
            Worker
          </text>
          <text x="398" y="215" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            Heartbeat 10s
          </text>
        </g>

        <g {...nodeInteractiveProps("pgSvc", "PostgreSQL Container", onSelectNode)}>
          <rect
            x="590"
            y="58"
            width="134"
            height="74"
            rx="10"
            fill={nPg.fill}
            stroke={nPg.stroke}
            strokeWidth={nPg.strokeWidth}
          />
          <text x="602" y="80" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            CONTAINER 2
          </text>
          <text x="602" y="99" fontSize="13" fontWeight="700" fill="var(--dd-ink)">
            postgres:17
          </text>
          <text x="602" y="117" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            pg-data volume
          </text>
        </g>

        <g {...nodeInteractiveProps("redisSvc", "Redis Container", onSelectNode)}>
          <rect
            x="590"
            y="156"
            width="134"
            height="74"
            rx="10"
            fill={nRedis.fill}
            stroke={nRedis.stroke}
            strokeWidth={nRedis.strokeWidth}
          />
          <text x="602" y="178" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
            CONTAINER 3
          </text>
          <text x="602" y="197" fontSize="13" fontWeight="700" fill="var(--dd-ink)">
            redis:8-alpine
          </text>
          <text
            x="602"
            y="215"
            fontSize="10.5"
            fontFamily="var(--font-mono)"
            fill="var(--dd-muted)"
          >
            AOF + volatile-lru
          </text>
        </g>

        <g data-packet="true" style={{ pointerEvents: "none" }}>
          <circle r="10" fill={packetFill} fillOpacity="0.24" />
          <circle r="5.5" fill={packetFill} stroke="var(--dd-paper)" strokeWidth="1.5" />
        </g>
      </svg>
    );
  }

  // Base62 Encoding & Cache Invalidation Race
  const nAdmin = nodePalette("admin", activeStep);
  const nSeq = nodePalette("seq", activeStep);
  const nPgStore = nodePalette("pgStore", activeStep);
  const nRedisMarker = nodePalette("redisMarker", activeStep);
  const nReader = nodePalette("reader", activeStep);

  const eAS = edgeStyle("e-admin-seq", "inv", activeStep);
  const eSP = edgeStyle("e-seq-pg", "inv", activeStep);
  const ePR = edgeStyle("e-pg-redis", "inv", activeStep);
  const eRR = edgeStyle("e-reader-redis", "inv", activeStep);

  return (
    <svg
      className="diagram-svg"
      viewBox="0 0 760 262"
      role="img"
      aria-label="Base62 encoding and cache invalidation race protection diagram"
    >
      <DiagramMarkers prefix="inv" />

      <rect
        x="20"
        y="16"
        width="720"
        height="228"
        rx="14"
        fill="var(--dd-paper-2)"
        fillOpacity="0.35"
        stroke="var(--dd-rule)"
        strokeDasharray="4 4"
      />
      <text x="34" y="38" fontSize="13" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
        BASE62 SEQUENCE (&gt;= 100,000) &amp; INVALIDATION RACE GUARD
      </text>

      <path
        data-edge-id="e-admin-seq"
        d="M 164 96 L 222 96"
        fill="none"
        stroke={eAS.stroke}
        strokeWidth={eAS.strokeWidth}
        opacity={eAS.opacity}
        markerEnd={eAS.markerEnd}
      />
      <path
        data-edge-id="e-seq-pg"
        d="M 358 96 L 404 96"
        fill="none"
        stroke={eSP.stroke}
        strokeWidth={eSP.strokeWidth}
        opacity={eSP.opacity}
        markerEnd={eSP.markerEnd}
      />
      <path
        data-edge-id="e-pg-redis"
        d="M 544 96 L 594 96"
        fill="none"
        stroke={ePR.stroke}
        strokeWidth={ePR.strokeWidth}
        opacity={ePR.opacity}
        markerEnd={ePR.markerEnd}
      />
      <path
        data-edge-id="e-reader-redis"
        d="M 544 192 L 664 138"
        fill="none"
        stroke={eRR.stroke}
        strokeWidth={eRR.strokeWidth}
        opacity={eRR.opacity}
        strokeDasharray="4 3"
        markerEnd={eRR.markerEnd}
      />

      <g {...nodeInteractiveProps("admin", "Admin API", onSelectNode)}>
        <rect
          x="30"
          y="58"
          width="134"
          height="76"
          rx="10"
          fill={nAdmin.fill}
          stroke={nAdmin.stroke}
          strokeWidth={nAdmin.strokeWidth}
        />
        <text x="42" y="80" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          ADMIN API
        </text>
        <text x="42" y="100" fontSize="13.5" fontWeight="700" fill="var(--dd-ink)">
          POST / PATCH
        </text>
        <text x="42" y="118" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          CSRF + Origin
        </text>
      </g>

      <g {...nodeInteractiveProps("seq", "Base62 Encoder", onSelectNode)}>
        <rect
          x="226"
          y="58"
          width="132"
          height="76"
          rx="10"
          fill={nSeq.fill}
          stroke={nSeq.stroke}
          strokeWidth={nSeq.strokeWidth}
        />
        <text x="238" y="80" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          ENCODER
        </text>
        <text x="238" y="100" fontSize="13.5" fontWeight="700" fill="var(--dd-ink)">
          Base62 ID
        </text>
        <text x="238" y="118" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          Retry max 5x
        </text>
      </g>

      <g {...nodeInteractiveProps("pgStore", "PostgreSQL Commit", onSelectNode)}>
        <rect
          x="408"
          y="58"
          width="136"
          height="76"
          rx="10"
          fill={nPgStore.fill}
          stroke={nPgStore.stroke}
          strokeWidth={nPgStore.strokeWidth}
        />
        <text x="420" y="80" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          COMMIT
        </text>
        <text x="420" y="100" fontSize="13.5" fontWeight="700" fill="var(--dd-ink)">
          PostgreSQL
        </text>
        <text x="420" y="118" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          INSERT / UPDATE
        </text>
      </g>

      <g {...nodeInteractiveProps("redisMarker", "Redis Invalidation Guard", onSelectNode)}>
        <rect
          x="598"
          y="58"
          width="132"
          height="76"
          rx="10"
          fill={nRedisMarker.fill}
          stroke={nRedisMarker.stroke}
          strokeWidth={nRedisMarker.strokeWidth}
        />
        <text x="610" y="80" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          REDIS GUARD
        </text>
        <text x="610" y="100" fontSize="13" fontWeight="700" fill="var(--dd-ink)">
          invalidated (5s)
        </text>
        <text x="610" y="118" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          Blocks stale SET NX
        </text>
      </g>

      <g {...nodeInteractiveProps("reader", "Concurrent Miss Reader", onSelectNode)}>
        <rect
          x="408"
          y="160"
          width="136"
          height="68"
          rx="10"
          fill={nReader.fill}
          stroke={nReader.stroke}
          strokeWidth={nReader.strokeWidth}
        />
        <text x="420" y="182" fontSize="11" fontFamily="var(--font-mono)" fill="var(--dd-muted)">
          CONCURRENT MISS
        </text>
        <text x="420" y="201" fontSize="13" fontWeight="700" fill="var(--dd-ink)">
          Stale Reader
        </text>
        <text x="420" y="218" fontSize="11" fontFamily="var(--dd-muted)">
          SET NX rejected
        </text>
      </g>

      <g data-packet="true" style={{ pointerEvents: "none" }}>
        <circle r="10" fill={packetFill} fillOpacity="0.24" />
        <circle r="5.5" fill={packetFill} stroke="var(--dd-paper)" strokeWidth="1.5" />
      </g>
    </svg>
  );
}
