import http from "http";
import dotenv from "dotenv";
import { createApp } from "./app";
import { getJwtSecret } from "./config/env";
import { pingDatabase } from "./database/connection";
import { waitForDatabase } from "./database/wait-db";
import { attachSocketServer } from "./realtime/socket";

dotenv.config();

const PORT = Number(process.env.PORT) || 3001;

async function startServer() {
  // Fail fast in production if JWT_SECRET is missing or insecure
  getJwtSecret();

  const maxRetries = Number(process.env.SERVER_DB_RETRIES) || 30;
  for (let i = 1; i <= maxRetries; i++) {
    try {
      await waitForDatabase(5, 2000);
      await pingDatabase();
      break;
    } catch (err) {
      console.warn(`[api] Aguardando banco (${i}/${maxRetries})...`, err);
      if (i === maxRetries) {
        console.error("[api] Não foi possível conectar ao MySQL. Encerrando.");
        process.exit(1);
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
  }

  const app = createApp();
  const server = http.createServer(app);
  attachSocketServer(server);

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`[api] Fleet Platform API em http://0.0.0.0:${PORT}`);
    console.log("[api] MySQL conectado e Socket.IO ativo.");
  });
}

startServer().catch((err) => {
  console.error("[api] Falha ao iniciar:", err);
  process.exit(1);
});
