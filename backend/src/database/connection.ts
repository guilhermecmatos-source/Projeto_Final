import crypto from "crypto";
import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

/** TLS opcional (TiDB Cloud): DB_SSL=true ativa TLS 1.2 ou superior. */
export function getSslConfig(): mysql.SslOptions | undefined {
  if (process.env.DB_SSL !== "true") return undefined;
  return {
    minVersion: "TLSv1.2",
    rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
  };
}

/** Conexão sem `database` (bootstrap/migração/seed). */
export function getBaseConnectionConfig(): mysql.ConnectionOptions {
  const url = process.env.DATABASE_URL;
  const ssl = getSslConfig();

  if (url?.startsWith("mysql://")) {
    const parsed = new URL(url);
    return {
      host: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : 3306,
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      ssl,
    };
  }

  return {
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    ssl,
  };
}

function getPoolConfig(): mysql.PoolOptions {
  return {
    ...getBaseConnectionConfig(),
    database: getDbName(),
    waitForConnections: true,
    connectionLimit: 10,
  };
}

export const pool = mysql.createPool(getPoolConfig());

const RETURNING_RE = /\s+RETURNING\s+(.+)$/i;

function extractTableName(sql: string): string | null {
  const insert = sql.match(/INSERT\s+INTO\s+`?(\w+)`?/i);
  if (insert) return insert[1];
  const update = sql.match(/UPDATE\s+`?(\w+)`?/i);
  if (update) return update[1];
  const del = sql.match(/DELETE\s+FROM\s+`?(\w+)`?/i);
  if (del) return del[1];
  return null;
}

const INSERT_PARTS_RE =
  /(INSERT\s+INTO\s+`?\w+`?\s*\()([^)]*)(\)\s*VALUES\s*\()([^()]*)(\))/i;

/** Localiza o parâmetro ligado ao `WHERE id = ?` sem assumir `params[0]`. */
export function extractIdParamIndex(sql: string): number {
  const match = sql.match(/\bWHERE\b[\s\S]*?\b`?id`?\s*=\s*\?/i);
  if (!match || match.index === undefined) return -1;
  const placeholderPos = match.index + match[0].lastIndexOf("?");
  return sql.slice(0, placeholderPos).split("?").length - 1;
}

/** Adiciona `id` (UUID explícito) ao INSERT ... RETURNING quando ausente. */
export function injectExplicitId(
  sql: string,
  params: unknown[]
): { sql: string; params: unknown[]; id: string } | null {
  const match = sql.match(INSERT_PARTS_RE);
  if (!match) return null;
  const [, head, columns, middle, values, tail] = match;
  const cols = columns.split(",");
  const vals = values.split(",").map((v) => v.trim());
  if (cols.length !== vals.length) return null;
  if (vals.some((v) => v !== "?")) return null;
  if (cols.some((c) => c.trim().replace(/`/g, "").toLowerCase() === "id")) return null;
  const id = crypto.randomUUID();
  return {
    sql: `${head}id, ${columns}${middle}?, ${values}${tail}`,
    params: [id, ...params],
    id,
  };
}

async function fetchAfterWrite<T>(
  baseSql: string,
  returningClause: string,
  explicitId?: string
): Promise<T[]> {
  const table = extractTableName(baseSql);
  if (!table || !explicitId) return [];

  const op = baseSql.trim().split(/\s+/)[0].toUpperCase();
  const cols = returningClause === "*" ? "*" : returningClause;

  if (op === "DELETE" && returningClause.toLowerCase() === "id") {
    return [{ id: explicitId }] as T[];
  }

  const [rows] = await pool.query(`SELECT ${cols} FROM \`${table}\` WHERE id = ? LIMIT 1`, [
    explicitId,
  ]);
  return rows as T[];
}

export async function query<T = unknown>(
  text: string,
  params?: unknown[]
): Promise<T[]> {
  let sql = text;
  let mappedParams: unknown[] = [];

  if (params && params.length > 0) {
    const placeholders: number[] = [];
    const regex = /\$(\d+)/g;
    let match;
    while ((match = regex.exec(text)) !== null) {
      placeholders.push(parseInt(match[1], 10));
    }

    if (placeholders.length > 0) {
      mappedParams = placeholders.map((idx) => params[idx - 1]);
      sql = text.replace(/\$(\d+)/g, "?");
    } else {
      mappedParams = params;
    }
  } else {
    mappedParams = params || [];
  }

  const returningMatch = sql.match(RETURNING_RE);

  if (!returningMatch) {
    const [rows] = await pool.query(sql, mappedParams as (string | number | boolean | null)[]);
    return rows as T[];
  }

  const returningClause = returningMatch[1].trim();
  let baseSql = sql.replace(RETURNING_RE, "").trim();
  const op = baseSql.trim().split(/\s+/)[0].toUpperCase();
  let writeParams = mappedParams;
  let explicitId: string | undefined;

  if (op === "INSERT") {
    // Se o INSERT já traz `id`, lê de volta por ele. Senão, injeta um UUID explícito.
    const insertColsMatch = baseSql.match(/INSERT\s+INTO\s+`?\w+`?\s*\(([^)]+)\)/i);
    if (insertColsMatch) {
      const cols = insertColsMatch[1].split(",").map((c) => c.trim().replace(/`/g, "").toLowerCase());
      const idIdx = cols.indexOf("id");
      if (idIdx >= 0 && typeof writeParams[idIdx] === "string") {
        explicitId = writeParams[idIdx] as string;
      }
    }
    if (!explicitId) {
      const injected = injectExplicitId(baseSql, writeParams);
      if (injected) {
        baseSql = injected.sql;
        writeParams = injected.params;
        explicitId = injected.id;
      }
    }
  } else if (op === "UPDATE" || op === "DELETE") {
    const idIndex = extractIdParamIndex(baseSql);
    if (idIndex >= 0 && idIndex < writeParams.length && writeParams[idIndex] != null) {
      explicitId = String(writeParams[idIndex]);
    }
  }

  const [result] = await pool.query(baseSql, writeParams as (string | number | boolean | null)[]);
  if (
    (op === "DELETE" || op === "UPDATE") &&
    result &&
    typeof result === "object" &&
    "affectedRows" in result &&
    Number((result as mysql.ResultSetHeader).affectedRows) === 0
  ) {
    return [];
  }
  return fetchAfterWrite<T>(baseSql, returningClause, explicitId);
}

export function getDbName(): string {
  const url = process.env.DATABASE_URL;
  if (url?.startsWith("mysql://")) {
    return new URL(url).pathname.replace(/^\//, "") || "fleet_db";
  }
  return process.env.DB_NAME || "fleet_db";
}

/** Testa conexão com o MySQL (útil no boot da API). */
export async function pingDatabase(): Promise<void> {
  await pool.query("SELECT 1");
}
