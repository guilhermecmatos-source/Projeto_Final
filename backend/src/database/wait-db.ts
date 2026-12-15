import mysql from "mysql2/promise";
import { getBaseConnectionConfig, getDbName } from "./connection";
import dotenv from "dotenv";

dotenv.config();

export async function waitForDatabase(
  maxRetries = Number(process.env.DB_WAIT_RETRIES) || 60,
  intervalMs = Number(process.env.DB_WAIT_INTERVAL) || 2000
): Promise<void> {
  const base = getBaseConnectionConfig();
  const dbName = getDbName();
  // Em bancos gerenciados (ex.: TiDB Cloud) o usuário pode não ter CREATE DATABASE.
  const createDatabase = process.env.DB_CREATE_DATABASE !== "false";

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const conn = await mysql.createConnection(base);
      await conn.query("SELECT 1");
      if (createDatabase) {
        await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
      }
      await conn.end();
      console.log(`[db] MySQL pronto (tentativa ${attempt}/${maxRetries}).`);
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[db] Aguardando MySQL (${attempt}/${maxRetries}): ${msg}`);
      if (attempt === maxRetries) throw err;
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  }
}
