const { spawn } = require("child_process");
const fs = require("fs");

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: "inherit", shell: true });
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}`))));
  });
}

(async () => {
  console.log("[backend] Aguardando MySQL e aplicando migrações...");
  await run("npm", ["run", "db:migrate"]);
  console.log("[backend] Iniciando API...");
  const isProd = process.env.NODE_ENV === "production";
  const useDist = isProd && fs.existsSync("dist/server.js");
  const server = useDist
    ? spawn("node", ["dist/server.js"], { stdio: "inherit" })
    : spawn("npm", ["run", "dev"], { stdio: "inherit", shell: true });
  server.on("close", (code) => process.exit(code ?? 0));
})().catch((err) => {
  console.error("[backend] Falha ao iniciar:", err.message);
  process.exit(1);
});
