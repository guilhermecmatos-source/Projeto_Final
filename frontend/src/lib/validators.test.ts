import { describe, expect, it } from "vitest";
import { validatePassword } from "./validators";

describe("validatePassword", () => {
  it("recusa senha com menos de 10 caracteres", () => {
    expect(validatePassword("abc123456").valid).toBe(false);
    expect(validatePassword("abc123").message).toContain("10 caracteres");
  });
  it("recusa senha sem número ou sem letra", () => {
    expect(validatePassword("abcdefghij").valid).toBe(false);
    expect(validatePassword("1234567890").valid).toBe(false);
  });
  it("aceita senha forte com 10+ caracteres, maiúscula, minúscula e número", () => {
    expect(validatePassword("Frota2026segura").valid).toBe(true);
    expect(validatePassword("frota2026segura").valid).toBe(false);
  });
});
