/**
 * Unit tests verifying OpenAPI 3.1 document generation from shared Zod schemas.
 */

import { describe, expect, it } from "vitest";
import { buildOpenApiSpec } from "../api/openapi.js";

describe("OpenAPI generation", () => {
  it("generates an OpenAPI 3.1 spec covering health, auth, URLs, and redirect routes", () => {
    const doc = buildOpenApiSpec("https://go.example.com");

    expect(doc.openapi).toBe("3.1.0");
    expect(doc.info.title).toBe("URLNest API");
    expect(doc.paths?.["/health/live"]).toBeDefined();
    expect(doc.paths?.["/health/ready"]).toBeDefined();
    expect(doc.paths?.["/api/v1/setup"]).toBeDefined();
    expect(doc.paths?.["/api/v1/auth/login"]).toBeDefined();
    expect(doc.paths?.["/api/v1/urls"]).toBeDefined();
    expect(doc.paths?.["/api/v1/urls/{id}"]).toBeDefined();
    expect(doc.paths?.["/{code}"]).toBeDefined();
    expect(doc.components?.schemas?.UrlObject).toBeDefined();
    expect(doc.components?.securitySchemes?.SessionCookie).toBeDefined();
  });
});
