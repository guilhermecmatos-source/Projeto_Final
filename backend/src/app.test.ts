import request from "supertest";
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

const queryMock = vi.fn();
const pingMock = vi.fn();

vi.mock("./database/connection", () => ({
  query: (...args: unknown[]) => queryMock(...args),
  pingDatabase: (...args: unknown[]) => pingMock(...args),
  getDbName: () => "fleet_db",
}));

import { createApp } from "./app";
import { getJwtSecret } from "./config/env";

function signToken(role: string, userId = "user-1") {
  return jwt.sign({ userId, email: "tester@fleetai.com", role }, getJwtSecret(), {
    expiresIn: "1h",
  });
}

describe("API integration & security suite", () => {
  const app = createApp();

  beforeEach(() => {
    process.env.NODE_ENV = "test";
    queryMock.mockReset();
    pingMock.mockReset();
  });

  it("GET /health returns 200 when database responds and 503 when disconnected", async () => {
    pingMock.mockResolvedValueOnce(undefined);
    const okRes = await request(app).get("/health");
    expect(okRes.status).toBe(200);
    expect(okRes.body.status).toBe("ok");
    expect(okRes.headers["x-content-type-options"]).toBe("nosniff");

    pingMock.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    const failRes = await request(app).get("/health");
    expect(failRes.status).toBe(503);
    expect(failRes.body.status).toBe("degraded");
  });

  it("blocks unauthenticated requests to protected endpoints", async () => {
    const res = await request(app).get("/api/vehicles");
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Token not provided");
  });

  it("enforces RBAC on /api/users for non-admin roles", async () => {
    const token = signToken("solicitante");
    const res = await request(app)
      .get("/api/users")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("Permissão insuficiente");
  });

  it("allows authenticated users to query marketplace, fuel/monthly, and ai-chat", async () => {
    const token = signToken("administrador");
    queryMock.mockResolvedValue([]);

    const mp = await request(app)
      .get("/api/marketplace")
      .set("Authorization", `Bearer ${token}`);
    expect(mp.status).toBe(200);
    expect(Array.isArray(mp.body)).toBe(true);

    const monthly = await request(app)
      .get("/api/fuel/monthly")
      .set("Authorization", `Bearer ${token}`);
    expect(monthly.status).toBe(200);
    expect(monthly.body).toHaveLength(12);

    const chat = await request(app)
      .post("/api/ai-chat")
      .set("Authorization", `Bearer ${token}`)
      .send({
        messages: [{ role: "user", text: "Como verifico o nível de óleo?" }],
        activeModule: "maintenance",
      });
    expect(chat.status).toBe(200);
    expect(chat.body.reply).toContain("óleo");
  });

  it("returns route waypoints on GET /api/geocoding/routes/points", async () => {
    const token = signToken("gestor");
    const res = await request(app)
      .get("/api/geocoding/routes/points?origin=Palmas&destination=Gurupi")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.points)).toBe(true);
    expect(res.body.points.length).toBeGreaterThan(2);
  });

  it("returns 404 JSON for unknown routes and 400 for invalid JSON", async () => {
    const notFound = await request(app).get("/api/non-existent");
    expect(notFound.status).toBe(404);
    expect(notFound.body.error).toBe("Route not found");

    const badJson = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{invalid");
    expect(badJson.status).toBe(400);
  });
});
