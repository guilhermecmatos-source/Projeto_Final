import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResultSetHeader } from "mysql2/promise";

const { poolQueryMock } = vi.hoisted(() => ({ poolQueryMock: vi.fn() }));

vi.mock("mysql2/promise", () => ({
  default: {
    createPool: () => ({ query: poolQueryMock }),
  },
}));

import { extractIdParamIndex, injectExplicitId, query } from "./connection";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function writeResult(affectedRows: number): ResultSetHeader {
  return { affectedRows } as ResultSetHeader;
}

describe("extractIdParamIndex", () => {
  it("finds the placeholder bound to WHERE id even when it is not the first parameter", () => {
    expect(extractIdParamIndex("UPDATE contracts SET status = ?, sent_at = NOW() WHERE id = ?")).toBe(1);
    expect(extractIdParamIndex("DELETE FROM drivers WHERE id = ?")).toBe(0);
    expect(extractIdParamIndex("UPDATE maintenances SET completed_at = NOW() WHERE id = ?")).toBe(0);
    expect(extractIdParamIndex("UPDATE vehicles SET status = ?")).toBe(-1);
  });
});

describe("injectExplicitId", () => {
  it("adds an explicit UUID id column and shifts the params", () => {
    const injected = injectExplicitId(
      "INSERT INTO chat_messages (sender_id, receiver_id, message) VALUES (?, ?, ?)",
      ["a", "b", "hi"]
    );
    expect(injected).not.toBeNull();
    expect(injected!.sql).toContain("(id, sender_id, receiver_id, message)");
    expect(injected!.params[0]).toMatch(UUID_RE);
    expect(injected!.params.slice(1)).toEqual(["a", "b", "hi"]);
  });

  it("does not inject when the INSERT already provides an id or uses non-placeholder values", () => {
    expect(
      injectExplicitId("INSERT INTO partners (id, name) VALUES (?, ?)", ["x", "y"])
    ).toBeNull();
    expect(
      injectExplicitId("INSERT INTO alerts (message) VALUES (NOW())", [])
    ).toBeNull();
  });
});

describe("query with RETURNING", () => {
  beforeEach(() => {
    poolQueryMock.mockReset();
  });

  it("reads back UPDATE rows using the dynamic WHERE id parameter", async () => {
    poolQueryMock
      .mockResolvedValueOnce([writeResult(1)])
      .mockResolvedValueOnce([[{ id: "contract-1", status: "enviado" }]]);

    const rows = await query<{ id: string; status: string }>(
      "UPDATE contracts SET status = $2 WHERE id = $1 RETURNING *",
      ["contract-1", "enviado"]
    );

    expect(rows).toEqual([{ id: "contract-1", status: "enviado" }]);
    const selectCall = poolQueryMock.mock.calls[1];
    expect(String(selectCall[0])).toContain("WHERE id = ?");
    expect(selectCall[1]).toEqual(["contract-1"]);
  });

  it("returns [] when an UPDATE affects no rows", async () => {
    poolQueryMock.mockResolvedValueOnce([writeResult(0)]);

    const rows = await query(
      "UPDATE drivers SET name = $2 WHERE id = $1 RETURNING *",
      ["missing", "Novo"]
    );

    expect(rows).toEqual([]);
    expect(poolQueryMock).toHaveBeenCalledTimes(1);
  });

  it("returns [] when a DELETE affects no rows", async () => {
    poolQueryMock.mockResolvedValueOnce([writeResult(0)]);

    const rows = await query("DELETE FROM drivers WHERE id = $1 RETURNING id", ["missing"]);

    expect(rows).toEqual([]);
    expect(poolQueryMock).toHaveBeenCalledTimes(1);
  });

  it("sends an explicit UUID for INSERT ... RETURNING without an id column", async () => {
    poolQueryMock
      .mockResolvedValueOnce([writeResult(1)])
      .mockResolvedValueOnce([[{ id: "generated" }]]);

    await query(
      "INSERT INTO maintenances (vehicle_id, description) VALUES ($1, $2) RETURNING *",
      ["vehicle-1", "Troca de óleo"]
    );

    const insertCall = poolQueryMock.mock.calls[0];
    expect(String(insertCall[0])).toContain("(id, vehicle_id, description)");
    const params = insertCall[1] as string[];
    expect(params[0]).toMatch(UUID_RE);
    expect(params.slice(1)).toEqual(["vehicle-1", "Troca de óleo"]);
    expect(poolQueryMock.mock.calls[1][1]).toEqual([params[0]]);
  });

  it("keeps the provided id and reads back by it", async () => {
    const id = "7e0e2d1a-1f3b-4c9e-8a01-3f2b1d4c5e6f";
    poolQueryMock
      .mockResolvedValueOnce([writeResult(1)])
      .mockResolvedValueOnce([[{ id }]]);

    const rows = await query(
      "INSERT INTO partners (id, name) VALUES ($1, $2) RETURNING *",
      [id, "Oficina Central"]
    );

    expect(poolQueryMock.mock.calls[0][1]).toEqual([id, "Oficina Central"]);
    expect(poolQueryMock.mock.calls[1][1]).toEqual([id]);
    expect(rows).toEqual([{ id }]);
  });
});
