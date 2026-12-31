/**
 * Interactive architecture schematic player powered by GSAP (`useGSAP`, `gsap.timeline`,
 * and `gsap.matchMedia` for `prefers-reduced-motion`).
 * Diagrams render immediately at full opacity with zero scroll-triggered entrance hides.
 */

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import type { DiagramSpec } from "./docs-data.js";
import { SchematicSvg } from "./diagrams/Schematics.js";

gsap.registerPlugin(useGSAP);

/** Props accepted by DiagramPlayer. */
interface DiagramPlayerProps {
  readonly spec: DiagramSpec;
}

/** Renders an interactive SVG schematic with GSAP timeline playback and keyboard navigation. */
export function DiagramPlayer({ spec }: DiagramPlayerProps) {
  const plateRef = useRef<HTMLDivElement | null>(null);
  const svgFrameRef = useRef<HTMLDivElement | null>(null);
  const [scenarioIndex, setScenarioIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const scenario = spec.scenarios[scenarioIndex] ?? spec.scenarios[0]!;
  const steps = scenario.steps;
  const activeStep = steps[stepIndex] ?? steps[0]!;

  const prevPacketRef = useRef(activeStep.packetPos);
  const lastScenarioKeyRef = useRef(`${spec.id}:${scenario.id}`);

  useEffect(() => {
    setScenarioIndex(0);
    setStepIndex(0);
    setIsPlaying(false);
  }, [spec.id]);

  // Advances playback cleanly without nesting state setters inside another updater.
  useEffect(() => {
    if (!isPlaying) return;
    if (stepIndex >= steps.length - 1) {
      setIsPlaying(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setStepIndex((prev) => Math.min(steps.length - 1, prev + 1));
    }, 1850);

    return () => window.clearTimeout(timer);
  }, [isPlaying, stepIndex, steps.length]);

  // Keeps the active signal packet centered inside horizontally scrollable mobile frames.
  useEffect(() => {
    const frame = svgFrameRef.current;
    if (!frame || frame.scrollWidth <= frame.clientWidth) return;
    const ratio = activeStep.packetPos.x / 760;
    const targetLeft = Math.max(0, ratio * frame.scrollWidth - frame.clientWidth / 2);
    frame.scrollTo({ left: targetLeft, behavior: "smooth" });
  }, [activeStep.packetPos.x, spec.id, scenario.id]);

  // Animates signal packet translation (x/y transform) and highlights active nodes cleanly.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(
        {
          reduceMotion: "(prefers-reduced-motion: reduce)",
          fullMotion: "(prefers-reduced-motion: no-preference)",
        },
        (context) => {
          const reduceMotion = context.conditions?.["reduceMotion"] ?? false;
          const packet = plateRef.current?.querySelector<SVGGElement>("[data-packet='true']");
          const scenarioKey = `${spec.id}:${scenario.id}`;
          const scenarioChanged = lastScenarioKeyRef.current !== scenarioKey;

          if (packet) {
            if (scenarioChanged || reduceMotion) {
              gsap.set(packet, { x: activeStep.packetPos.x, y: activeStep.packetPos.y });
              lastScenarioKeyRef.current = scenarioKey;
              prevPacketRef.current = activeStep.packetPos;
            } else {
              const fromPos = prevPacketRef.current;
              const tl = gsap.timeline({ defaults: { ease: "power3.out" } });

              tl.fromTo(
                packet,
                { x: fromPos.x, y: fromPos.y },
                { x: activeStep.packetPos.x, y: activeStep.packetPos.y, duration: 0.48 },
                0,
              );

              activeStep.activeNodes.forEach((nodeId) => {
                const nodeEl = plateRef.current?.querySelector<SVGGElement>(
                  `[data-node-id='${nodeId}']`,
                );
                if (nodeEl) {
                  tl.fromTo(
                    nodeEl,
                    { scale: 0.985, transformOrigin: "center center" },
                    { scale: 1, duration: 0.34, ease: "back.out(1.6)", clearProps: "transform" },
                    0,
                  );
                }
              });

              activeStep.activeEdges.forEach((edgeId) => {
                const edgeEl = plateRef.current?.querySelector<SVGPathElement>(
                  `[data-edge-id='${edgeId}']`,
                );
                if (edgeEl) {
                  tl.fromTo(edgeEl, { opacity: 0.65 }, { opacity: 1, duration: 0.28 }, 0.04);
                }
              });

              prevPacketRef.current = activeStep.packetPos;
            }
          } else {
            lastScenarioKeyRef.current = scenarioKey;
            prevPacketRef.current = activeStep.packetPos;
          }
        },
      );

      return () => mm.revert();
    },
    { scope: plateRef, dependencies: [spec.id, scenario.id, activeStep.id] },
  );

  /** Switches scenario and resets playhead to step 1 without autoplay. */
  function handleScenarioChange(index: number): void {
    setScenarioIndex(index);
    setStepIndex(0);
    setIsPlaying(false);
  }

  /** Replays the active scenario from step 1. */
  function handleReplay(): void {
    setStepIndex(0);
    setIsPlaying(true);
  }

  /** Jumps to the first scenario step involving a clicked SVG architecture node. */
  function handleSelectNode(nodeId: string): void {
    const matchIndex = steps.findIndex((step) => step.activeNodes.includes(nodeId));
    if (matchIndex >= 0) {
      setIsPlaying(false);
      setStepIndex(matchIndex);
    }
  }

  /** Supports Left/Right step scrubbing from the control toolbar. */
  function handleToolbarKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setIsPlaying(false);
      setStepIndex((i) => Math.min(steps.length - 1, i + 1));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      setIsPlaying(false);
      setStepIndex((i) => Math.max(0, i - 1));
    }
  }

  return (
    <div ref={plateRef} className="diagram-plate">
      <div className="diagram-plate-header">
        <div>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, letterSpacing: "-0.02em" }}>
            {spec.title}
          </h3>
          <p className="panel-meta" style={{ margin: "2px 0 0", fontSize: 12.5 }}>
            {spec.subtitle}
          </p>
        </div>

        <span className="kbd-hint tabular">
          Step {stepIndex + 1} / {steps.length}
        </span>
      </div>

      <div className="diagram-scenario-bar" role="group" aria-label={`${spec.title} scenarios`}>
        {spec.scenarios.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            className="scenario-btn"
            aria-pressed={idx === scenarioIndex}
            onClick={() => handleScenarioChange(idx)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="diagram-workspace">
        <div className="diagram-canvas-wrap">
          <p className="panel-meta" style={{ margin: 0, fontSize: 13 }}>
            {scenario.summary}
          </p>

          <div
            ref={svgFrameRef}
            className="diagram-svg-frame"
            role="region"
            aria-label={`${spec.title} diagram canvas`}
          >
            <SchematicSvg
              specId={spec.id}
              activeStep={activeStep}
              onSelectNode={handleSelectNode}
            />
          </div>

          <p className="diagram-mobile-hint">
            Swipe horizontally to inspect nodes or tap any block.
          </p>

          <div className="diagram-controls" onKeyDown={handleToolbarKeyDown}>
            <div className="toolbar-group">
              <button
                type="button"
                className="ts-button"
                style={{ minHeight: 36, padding: "6px 14px" }}
                onClick={() => {
                  if (stepIndex >= steps.length - 1 && !isPlaying) {
                    setStepIndex(0);
                  }
                  setIsPlaying((playing) => !playing);
                }}
              >
                {isPlaying ? (
                  <Pause size={14} aria-hidden="true" />
                ) : (
                  <Play size={14} aria-hidden="true" />
                )}
                <span>{isPlaying ? "Pause" : "Play"}</span>
              </button>

              <button
                type="button"
                className="utility-btn"
                disabled={stepIndex === 0}
                onClick={() => {
                  setIsPlaying(false);
                  setStepIndex((i) => Math.max(0, i - 1));
                }}
                aria-label="Step back"
              >
                <SkipBack size={14} aria-hidden="true" />
                <span>Prev</span>
              </button>

              <button
                type="button"
                className="utility-btn"
                disabled={stepIndex >= steps.length - 1}
                onClick={() => {
                  setIsPlaying(false);
                  setStepIndex((i) => Math.min(steps.length - 1, i + 1));
                }}
                aria-label="Step forward"
              >
                <span>Next</span>
                <SkipForward size={14} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="utility-btn"
                onClick={handleReplay}
                aria-label="Replay scenario"
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Replay</span>
              </button>
            </div>

            <span className="panel-meta mono" style={{ fontSize: 12 }}>
              Click any node or use ← / → keys
            </span>
          </div>
        </div>

        <div className="diagram-narration">
          <div
            aria-live="polite"
            style={{
              paddingBottom: 10,
              borderBottom: "1px solid var(--border)",
            }}
          >
            <span
              className="mono"
              style={{ fontSize: 12, color: "var(--accent)", fontWeight: 700 }}
            >
              ACTIVE STEP · 0{stepIndex + 1}
            </span>
            <div style={{ fontSize: 15, fontWeight: 700, marginTop: 4 }}>{activeStep.title}</div>
            <p className="panel-meta" style={{ margin: "6px 0 0", color: "var(--text-secondary)" }}>
              {activeStep.detail}
            </p>
          </div>

          <ol className="step-list" aria-label="Scenario steps">
            {steps.map((step, idx) => (
              <li key={step.id}>
                <button
                  type="button"
                  className="step-row-btn"
                  aria-current={idx === stepIndex ? "step" : undefined}
                  onClick={() => {
                    setIsPlaying(false);
                    setStepIndex(idx);
                  }}
                >
                  <span className="step-index">0{idx + 1}</span>
                  <span>
                    <span className="step-title">{step.title}</span>
                    <span className="step-detail">{step.detail}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
