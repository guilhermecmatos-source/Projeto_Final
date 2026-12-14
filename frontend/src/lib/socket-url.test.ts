import { describe, expect, it } from "vitest";
import { resolveSocketUrl } from "./socket-url";

describe("resolveSocketUrl", () => {
  it("uses the configured API socket URL", () => {
    expect(
      resolveSocketUrl("https://api.example.test", "production", "https://app.test")
    ).toBe("https://api.example.test");
  });

  it("does not assume the deployed app serves the API", () => {
    expect(resolveSocketUrl(undefined, "production", "https://app.test")).toBeNull();
  });

  it("uses port 3001 for a local development server", () => {
    expect(resolveSocketUrl(undefined, "development", "http://localhost:3000")).toBe(
      "http://localhost:3001"
    );
  });

  it("does not connect during server rendering", () => {
    expect(resolveSocketUrl(undefined, "development", undefined)).toBeNull();
  });
});
