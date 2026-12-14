import request from "supertest";
import jwt from "jsonwebtoken";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const queryMock = vi.fn();
const pingMock = vi.fn();

vi.mock("./database/connection", () => ({
  query: (...args: unknown[]) => queryMock(...args),
  pingDatabase: (...args: unknown[]) => pingMock(...args),
  getDbName: () => "fleet_db",
}));

import { createApp } from "./app";
import { getJwtSecret } from "./config/env";
import { extractHandshakeToken } from "./realtime/socket";

function signToken(role: string, userId = "user-1") {
  return jwt.sign({ userId, email: "tester@fleetai.com", role }, getJwtSecret(), {
    expiresIn: "1h",
  });
}

function bearer(role: string, userId = "user-1") {
  return `Bearer ${signToken(role, userId)}`;
}

const originalNodeEnv = process.env.NODE_ENV;
const originalCorsOrigin = process.env.CORS_ORIGIN;

describe("security: RBAC and scoping", () => {
  const app = createApp();

  beforeEach(() => {
    process.env.NODE_ENV = "test";
    queryMock.mockReset();
    pingMock.mockReset();
  });

  afterAll(() => {
    process.env.NODE_ENV = originalNodeEnv;
    if (originalCorsOrigin === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = originalCorsOrigin;
  });

  it("restricts GET /api/contracts to managers and administrators", async () => {
    const denied = await request(app)
      .get("/api/contracts")
      .set("Authorization", bearer("solicitante"));
    expect(denied.status).toBe(403);

    queryMock.mockResolvedValueOnce([]);
    const allowed = await request(app)
      .get("/api/contracts")
      .set("Authorization", bearer("gestor"));
    expect(allowed.status).toBe(200);
  });

  it("restricts GET /api/contracts/:id to managers and administrators", async () => {
    const denied = await request(app)
      .get("/api/contracts/contract-1")
      .set("Authorization", bearer("motorista"));
    expect(denied.status).toBe(403);

    queryMock.mockResolvedValueOnce([{ id: "contract-1" }]);
    const allowed = await request(app)
      .get("/api/contracts/contract-1")
      .set("Authorization", bearer("administrador"));
    expect(allowed.status).toBe(200);
  });

  it("limits GET /api/ruv to the requester's own records for non-managers", async () => {
    queryMock.mockResolvedValueOnce([]);
    const res = await request(app)
      .get("/api/ruv")
      .set("Authorization", bearer("solicitante", "requester-1"));
    expect(res.status).toBe(200);

    const [sql, params] = queryMock.mock.calls[0];
    expect(String(sql)).toContain("r.requester_id = ?");
    expect(params).toEqual(["requester-1"]);
  });

  it("hides other requesters' RUV records from non-managers", async () => {
    queryMock.mockResolvedValueOnce([
      { id: "ruv-1", requester_id: "someone-else", status: "pendente" },
    ]);
    const res = await request(app)
      .get("/api/ruv/ruv-1")
      .set("Authorization", bearer("solicitante", "requester-1"));
    expect(res.status).toBe(403);
  });

  it("lets managers read any RUV record", async () => {
    queryMock.mockResolvedValueOnce([
      { id: "ruv-1", requester_id: "someone-else", status: "pendente" },
    ]);
    const res = await request(app)
      .get("/api/ruv/ruv-1")
      .set("Authorization", bearer("gestor", "manager-1"));
    expect(res.status).toBe(200);
  });

  it("restricts partner messages to managers and derives the sender from the token", async () => {
    const denied = await request(app)
      .post("/api/partners/partner-1/messages")
      .set("Authorization", bearer("solicitante"))
      .send({ message: "oi", sender_name: "spoofed" });
    expect(denied.status).toBe(403);

    queryMock
      .mockResolvedValueOnce([{ id: "partner-1" }])
      .mockResolvedValueOnce([{ id: "msg-1" }]);

    const allowed = await request(app)
      .post("/api/partners/partner-1/messages")
      .set("Authorization", bearer("gestor"))
      .send({ message: "oi", sender_name: "spoofed" });

    expect(allowed.status).toBe(201);
    const insertParams = queryMock.mock.calls[1][1] as unknown[];
    expect(insertParams[2]).toBe("tester@fleetai.com");
    expect(insertParams).not.toContain("spoofed");
  });
});

describe("security: uploads and CORS", () => {
  const app = createApp();

  beforeEach(() => {
    process.env.NODE_ENV = "test";
    queryMock.mockReset();
  });

  it("requires authentication to read uploaded files", async () => {
    const res = await request(app).get("/uploads/anything.png");
    expect(res.status).toBe(401);
  });

  it("accepts the HttpOnly cookie for upload downloads", async () => {
    const token = signToken("gestor");
    const res = await request(app)
      .get("/uploads/missing.png")
      .set("Cookie", `fleet_token=${token}`);
    expect(res.status).toBe(404);
  });

  it("confines upload paths to the uploads directory", async () => {
    const token = signToken("gestor");
    const res = await request(app)
      .get("/uploads/..%2F..%2Fpackage.json")
      .set("Authorization", `Bearer ${token}`);
    expect([400, 404]).toContain(res.status);
    expect(JSON.stringify(res.body)).not.toContain("dependencies");
  });

  it("blocks cross-origin requests in production when CORS_ORIGIN is not set", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.CORS_ORIGIN;
    process.env.JWT_SECRET = "production-secret-with-enough-length";

    const prodApp = createApp();
    const blocked = await request(prodApp)
      .get("/health")
      .set("Origin", "https://evil.example");
    expect(blocked.status).toBe(403);

    const sameOriginless = await request(prodApp).get("/health");
    expect([200, 503]).toContain(sameOriginless.status);

    process.env.NODE_ENV = "test";
  });
});

describe("security: Socket.IO handshake token", () => {
  it("reads auth.token and Bearer header, rejecting empty values", () => {
    expect(
      extractHandshakeToken({ handshake: { auth: { token: " abc " }, headers: {} } })
    ).toBe("abc");
    expect(
      extractHandshakeToken({
        handshake: { auth: {}, headers: { authorization: "Bearer xyz" } },
      })
    ).toBe("xyz");
    expect(extractHandshakeToken({ handshake: { auth: {}, headers: {} } })).toBeNull();
    expect(
      extractHandshakeToken({ handshake: { auth: { token: "" }, headers: {} } })
    ).toBeNull();
  });
});
