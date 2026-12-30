/**
 * Interactive `diagram-design` plate powered by GSAP (`useGSAP`, `gsap.timeline`,
 * `ScrollTrigger`, and `gsap.matchMedia` for `prefers-reduced-motion`).
 */

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import type { DiagramSpec } from "./docs-data.js";
import { SchematicSvg } from "./diagrams/Schematics.js";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/** Props accepted by DiagramPlayer. */
interface DiagramPlayerProps {
  readonly spec: DiagramSpec;
}

/** Renders an interactive editorial SVG schematic with GSAP step choreography. */
export function DiagramPlayer({ spec }: DiagramPlayerProps) {
  const plateRef = useRef<HTMLDivElement | null>(null);
  const [scenarioIndex, setScenarioIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const scenario = spec.scenarios[scenarioIndex] ?? spec.scenarios[0]!;
  const steps = scenario.steps;
  const activeStep = steps[stepIndex] ?? steps[0]!;

  useEffect(() => {
    setStepIndex(0);
    setIsPlaying(false);
  }, [spec.id]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setStepIndex((prev) => {
        if (prev >= steps.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1850);
    return () => window.clearInterval(timer);
  }, [isPlaying, steps.length]);

  // Scroll-triggered subtle architectural settle (never hides nodes at opacity: 0).
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const nodes = gsap.utils.toArray<SVGElement>("[data-node-id]");
        const edges = gsap.utils.toArray<SVGElement>("[data-edge-id]");

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: plateRef.current,
            start: "top 98%",
            once: true,
          },
          defaults: { duration: 0.35, ease: "power2.out" },
        });

        tl.fromTo(
          nodes,
          { y: 6, opacity: 0.78 },
          { y: 0, opacity: 1, stagger: 0.04, clearProps: "transform,opacity" },
        ).fromTo(
          edges,
          { opacity: 0.45 },
          { opacity: 1, stagger: 0.03, clearProps: "opacity" },
          "<0.08",
        );
      });

      return () => mm.revert();
    },
    { scope: plateRef, dependencies: [spec.id] },
  );

  // Step-transition GSAP timeline animating the signal packet and active nodes.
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
          const duration = reduceMotion ? 0 : 0.48;

          const stepTl = gsap.timeline({
            defaults: { ease: "power3.out" },
          });

          if (packet) {
            stepTl.to(packet, {
              attr: {
                transform: `translate(${activeStep.packetPos.x}, ${activeStep.packetPos.y})`,
              },
              duration,
            });
          }

          activeStep.activeNodes.forEach((nodeId) => {
            const nodeEl = plateRef.current?.querySelector<SVGGElement>(
              `[data-node-id='${nodeId}']`,
            );
            if (nodeEl && !reduceMotion) {
              stepTl.fromTo(
                nodeEl,
                { scale: 0.985, transformOrigin: "center center" },
                { scale: 1, duration: 0.34, ease: "back.out(1.6)", clearProps: "transform" },
                0,
              );
            }
          });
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

        <span className="kbd-hint">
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

          <SchematicSvg specId={spec.id} activeStep={activeStep} />

          <div className="diagram-controls">
            <div className="toolbar-group">
              <button
                type="button"
                className="ts-button"
                style={{ minHeight: 34, padding: "5px 12px" }}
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

            <span className="panel-meta mono" style={{ fontSize: 11.5 }}>
              GSAP Timeline · diagram-design SVG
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
              style={{ fontSize: 11, color: "var(--accent)", fontWeight: 700 }}
            >
              ACTIVE STEP · 0{stepIndex + 1}
            </span>
            <div style={{ fontSize: 15, fontWeight: 700, marginTop: 4 }}>{activeStep.title}</div>
            <p className="panel-meta" style={{ margin: "6px 0 0", color: "var(--text-secondary)" }}>
              {activeStep.detail}
            </p>
          </div>

          <div className="step-list" role="list" aria-label="Scenario steps">
            {steps.map((step, idx) => (
              <button
                key={step.id}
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
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
