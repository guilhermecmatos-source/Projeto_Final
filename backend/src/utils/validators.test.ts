import { describe, expect, it } from "vitest";
import {
  normalizePlate,
  normalizeRole,
  validateCnh,
  validateCnpj,
  validateCpf,
  validateEmail,
  validatePhone,
  validatePlate,
  validatePositiveNumber,
  validateStrongPassword,
} from "./validators";

describe("backend validators", () => {
  it("validates CPF checksums correctly", () => {
    expect(validateCpf("52998224725").valid).toBe(true);
    expect(validateCpf("11111111111").valid).toBe(false);
    expect(validateCpf("12345678900").valid).toBe(false);
  });

  it("validates CNPJ checksums correctly", () => {
    expect(validateCnpj("11222333000181").valid).toBe(true);
    expect(validateCnpj("00000000000000").valid).toBe(false);
    expect(validateCnpj("123").valid).toBe(false);
  });

  it("validates Mercosul and legacy plates", () => {
    expect(validatePlate("ABC1D23").valid).toBe(true);
    expect(validatePlate("ABC-1234").valid).toBe(true);
    expect(normalizePlate("abc-1d23")).toBe("ABC1D23");
    expect(validatePlate("1234567").valid).toBe(false);
  });

  it("validates emails, phones, CNH and positive numbers", () => {
    expect(validateEmail("user@fleetai.com").valid).toBe(true);
    expect(validateEmail("invalid-email").valid).toBe(false);
    expect(validatePhone("11987654321").valid).toBe(true);
    expect(validatePhone("123").valid).toBe(false);
    expect(validateCnh("12345678901").valid).toBe(true);
    expect(validateCnh("123").valid).toBe(false);
    expect(validatePositiveNumber(10, "Litros").valid).toBe(true);
    expect(validatePositiveNumber(0, "Litros").valid).toBe(false);
    expect(validatePositiveNumber(0, "Odômetro", true).valid).toBe(true);
  });

  it("normalizes legacy and modern RBAC roles", () => {
    expect(normalizeRole("admin")).toBe("administrador");
    expect(normalizeRole("attendant")).toBe("gestor");
    expect(normalizeRole("client")).toBe("solicitante");
    expect(normalizeRole("motorista")).toBe("motorista");
    expect(normalizeRole("unknown")).toBe("solicitante");
  });
  it("requires strong passwords (>=10, mixed case and digit)", () => {
    expect(validateStrongPassword("curta1A").valid).toBe(false);
    expect(validateStrongPassword("somenteminuscula1").valid).toBe(false);
    expect(validateStrongPassword("SemNumeroAqui").valid).toBe(false);
    expect(validateStrongPassword("SenhaForte123").valid).toBe(true);
  });
});
