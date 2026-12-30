/**
 * Frontend unit tests covering shared contract resolution, preview telemetry,
 * and documentation/diagram spec integrity.
 */

import { describe, expect, it } from "vitest";
import { LiveHealthResponseSchema } from "@urlnest/shared";
import { DIAGRAM_SPECS, DOC_SECTIONS } from "../docs-portal/docs-data.js";
import {
  createPreviewUrl,
  getPreviewSummary,
  getPreviewTimeseries,
} from "../services/preview-data.js";

describe("frontend workspace smoke & diagram specs", () => {
  it("parses shared liveness contract", () => {
    const parsed = LiveHealthResponseSchema.parse({
      status: "ok",
      timestamp: "2026-12-29T10:30:00.000Z",
    });

    expect(parsed.status).toBe("ok");
  });

  it("provides consistent preview summary and timeseries data", () => {
    const series = getPreviewTimeseries("2026-12-01", "2026-12-07");
    const summary = getPreviewSummary("2026-12-01", "2026-12-07");

    expect(series.points).toHaveLength(7);
    expect(summary.totalClicks).toBe(series.points.reduce((acc, p) => acc + p.clicks, 0));
    expect(summary.uniqueIsEstimate).toBe(true);
  });

  it("creates Base62 preview URLs without custom alias", () => {
    const created = createPreviewUrl({ originalUrl: "https://example.com/architecture" });
    expect(created.shortCode.length).toBeGreaterThanOrEqual(3);
    expect(created.isCustom).toBe(false);
    expect(created.status).toBe("active");
  });

  it("keeps all documentation sections and GSAP diagram specs populated", () => {
    expect(DOC_SECTIONS.length).toBe(6);
    for (const spec of Object.values(DIAGRAM_SPECS)) {
      expect(spec.scenarios.length).toBeGreaterThanOrEqual(2);
      for (const scenario of spec.scenarios) {
        expect(scenario.steps.length).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
