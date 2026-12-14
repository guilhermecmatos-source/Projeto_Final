import { afterEach, describe, expect, it } from "vitest";
import { getAllowedCorsOrigins, getJwtSecret } from "./env";

describe("security env configuration", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("rejects missing or default JWT_SECRET in production", () => {
    process.env.NODE_ENV = "production";
    delete process.env.JWT_SECRET;
    expect(() => getJwtSecret()).toThrow();

    process.env.JWT_SECRET = "fallback-secret";
    expect(() => getJwtSecret()).toThrow();

    process.env.JWT_SECRET = "short";
    expect(() => getJwtSecret()).toThrow();
  });

  it("accepts strong JWT_SECRET in production", () => {
    process.env.NODE_ENV = "production";
    process.env.JWT_SECRET = "a-very-strong-production-secret-123456";
    expect(getJwtSecret()).toBe("a-very-strong-production-secret-123456");
  });

  it("parses CORS_ORIGIN and disables implicit localhost in production", () => {
    process.env.NODE_ENV = "production";
    process.env.CORS_ORIGIN = "https://fleetai.netlify.app, https://admin.fleetai.com";
    expect(getAllowedCorsOrigins()).toEqual([
      "https://fleetai.netlify.app",
      "https://admin.fleetai.com",
    ]);
  });
});
