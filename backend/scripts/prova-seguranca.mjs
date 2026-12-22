/**
 * Prova real de segurança/CRUD contra um servidor rodando com banco de TESTE.
 *
 * Uso (nunca contra produção/dado real):
 *   DB_NAME=fleetai_test_backend NODE_ENV=test SEED_DEMO_DATA=false \
 *   SEED_ADMIN_EMAIL=admin@teste.local SEED_ADMIN_PASSWORD='...' \
 *   npx tsx src/database/migrate.ts
 *   DB_NAME=fleetai_test_backend NODE_ENV=test PORT=3101 \
 *   CORS_ORIGIN=http://localhost:3000 npx tsx src/server.ts &
 *   PROVA_ADMIN_EMAIL=admin@teste.local PROVA_ADMIN_PASSWORD='...' \
 *   node scripts/prova-seguranca.mjs
 */
const BASE = process.env.PROVA_BASE_URL || "http://127.0.0.1:3101";
const ADMIN_EMAIL = process.env.PROVA_ADMIN_EMAIL || "admin@teste.local";
const ADMIN_PASSWORD = process.env.PROVA_ADMIN_PASSWORD || "";
if (!ADMIN_PASSWORD) {
  console.error("Defina PROVA_ADMIN_PASSWORD (senha do admin do banco de teste).");
  process.exit(2);
}

let passed = 0;
let failed = 0;
function check(name, condition, extra = "") {
  if (condition) {
    passed++;
    console.log(`OK   ${name}`);
  } else {
    failed++;
    console.log(`FALHA ${name} ${extra}`);
  }
}

async function req(method, path, { token, body, headers = {}, form } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: form ? form : body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* texto puro */
  }
  return { status: res.status, json, text, headers: res.headers };
}

async function login(email, password) {
  const r = await req("POST", "/api/auth/login", { body: { email, password } });
  return r;
}

const stamp = Date.now().toString(36);
const PW = "SenhaTeste123";

async function main() {
  // Health + CORS
  const health = await req("GET", "/health");
  check("health 200", health.status === 200, `status=${health.status}`);
  check("CSP presente", (health.headers.get("content-security-policy") || "").includes("default-src 'self'"));
  const corsBad = await req("GET", "/health", { headers: { Origin: "https://evil.example.com" } });
  check("CORS origem estranha negada (403, sem ACAO)", corsBad.status === 403 && !corsBad.headers.get("access-control-allow-origin"), `status=${corsBad.status}`);
  const corsOk = await req("GET", "/health", { headers: { Origin: "http://localhost:3000" } });
  check("CORS origem configurada liberada", corsOk.status === 200 && corsOk.headers.get("access-control-allow-origin") === "http://localhost:3000");

  // Login admin + senha fraca no cadastro
  const adminLogin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  check("login admin", adminLogin.status === 200 && !!adminLogin.json?.token, `status=${adminLogin.status}`);
  const admin = adminLogin.json.token;
  const adminId = adminLogin.json.user.id;

  const weak = await req("POST", "/api/auth/register", {
    body: { name: "Fraco", email: `fraco-${stamp}@teste.local`, password: "fraca123", role: "gestor" },
  });
  check("cadastro com senha fraca negado", weak.status === 400, `status=${weak.status}`);

  // Usuários por papel (via admin)
  async function createUser(name, role, cpf) {
    const email = `${role}-${stamp}-${Math.random().toString(36).slice(2, 7)}@teste.local`;
    const r = await req("POST", "/api/users", {
      token: admin,
      body: { name, email, password: PW, role, cpf },
    });
    check(`criar usuário ${role}`, r.status === 201, `status=${r.status} ${JSON.stringify(r.json)}`);
    const l = await login(email, PW);
    check(`login ${role}`, l.status === 200, `status=${l.status}`);
    return { id: r.json.id, email, token: l.json.token };
  }
  const gestor = await createUser("Gestor Teste", "gestor", "52998224725");
  const mot1User = await createUser("Motorista Um", "motorista", "39053344705");
  const mot2User = await createUser("Motorista Dois", "motorista", "15350946056");
  const solicitante = await createUser("Solicitante Teste", "solicitante", "11144477735");

  // Admin não exclui a si mesmo
  const selfDelete = await req("DELETE", `/api/users/${adminId}`, { token: admin });
  check("admin não exclui a si mesmo", selfDelete.status === 400, `status=${selfDelete.status}`);

  // Veículos CRUD
  const plate = `TST${Math.floor(Math.random() * 10)}A${Math.floor(10 + Math.random() * 89)}`;
  const vehicle = await req("POST", "/api/vehicles", {
    token: gestor.token,
    body: { plate, brand: "Toyota", model: "Hilux", year: 2023, status: "active", mileage: 10000 },
  });
  check("criar veículo (gestor)", vehicle.status === 201, `status=${vehicle.status} ${JSON.stringify(vehicle.json)}`);
  const vehicleId = vehicle.json.id;
  const vehicleBad = await req("POST", "/api/vehicles", {
    token: gestor.token,
    body: { plate: "XX", brand: "A", model: "B", year: 1800 },
  });
  check("veículo inválido negado", vehicleBad.status === 400, `status=${vehicleBad.status}`);
  const vehicleUpd = await req("PUT", `/api/vehicles/${vehicleId}`, {
    token: gestor.token,
    body: { mileage: 10100 },
  });
  check("atualizar veículo", vehicleUpd.status === 200 && Number(vehicleUpd.json.mileage) === 10100);
  const vehicleAsDriver = await req("POST", "/api/vehicles", {
    token: mot1User.token,
    body: { plate: "ABC1D23", brand: "A", model: "B", year: 2022 },
  });
  check("motorista não cria veículo", vehicleAsDriver.status === 403);

  // Motoristas CRUD + vínculo com login
  async function createDriver(name, cpf, license, userId) {
    const r = await req("POST", "/api/drivers", {
      token: gestor.token,
      body: {
        name,
        license_number: license,
        phone: "11987654321",
        cpf,
        rg: "SP-1234567",
        cnh_category: "B",
        cnh_expiry: "2028-01-01",
        status: "ativo",
        vehicle_id: vehicleId,
        user_id: userId,
      },
    });
    check(`criar motorista ${name}`, r.status === 201, `status=${r.status} ${JSON.stringify(r.json)}`);
    return r.json;
  }
  const driver1 = await createDriver("Motorista Um", "39053344705", "11122233344", mot1User.id);
  const driver2 = await createDriver("Motorista Dois", "15350946056", "55566677788", mot2User.id);

  const driversAsGestor = await req("GET", "/api/drivers", { token: gestor.token });
  check(
    "gestor vê CPF/CNH/telefone",
    driversAsGestor.status === 200 &&
      driversAsGestor.json.some((d) => d.id === driver1.id && d.cpf && d.license_number && d.phone)
  );
  const driversAsMot1 = await req("GET", "/api/drivers", { token: mot1User.token });
  check(
    "motorista vê só o próprio, sem CPF/RG/CNH/telefone",
    driversAsMot1.status === 200 &&
      driversAsMot1.json.length === 1 &&
      driversAsMot1.json[0].id === driver1.id &&
      !("cpf" in driversAsMot1.json[0]) &&
      !("rg" in driversAsMot1.json[0]) &&
      !("license_number" in driversAsMot1.json[0]) &&
      !("phone" in driversAsMot1.json[0]),
    JSON.stringify(driversAsMot1.json)
  );
  const driver2AsMot1 = await req("GET", `/api/drivers/${driver2.id}`, { token: mot1User.token });
  check("motorista negado no cadastro de outro", driver2AsMot1.status === 403);
  const driversAsSolicitante = await req("GET", "/api/drivers", { token: solicitante.token });
  check("solicitante negado em motoristas", driversAsSolicitante.status === 403);

  const driverUpd = await req("PUT", `/api/drivers/${driver1.id}`, {
    token: gestor.token,
    body: { phone: "11911112222" },
  });
  check("atualizar motorista", driverUpd.status === 200 && driverUpd.json.phone === "11911112222");

  // Financeiro negado para motorista/solicitante
  for (const [label, method, path, body] of [
    ["relatórios", "GET", "/api/reports"],
    ["inteligência", "GET", "/api/intelligence/metrics"],
    ["analytics", "GET", "/api/dashboard/analytics"],
    ["ai-chat financeiro", "POST", "/api/ai-chat", { messages: [{ role: "user", text: "qual o custo total?" }] }],
    ["relatório combustível", "GET", "/api/fuel/report"],
    ["manutenção (custo)", "GET", "/api/maintenance"],
    ["contratos", "GET", "/api/contracts"],
  ]) {
    const r = await req(method, path, { token: mot1User.token, body });
    check(`motorista negado: ${label}`, r.status === 403, `status=${r.status}`);
  }
  const reportsGestor = await req("GET", "/api/reports", { token: gestor.token });
  check("gestor acessa relatórios", reportsGestor.status === 200, `status=${reportsGestor.status}`);
  const dashboardMot = await req("GET", "/api/dashboard", { token: mot1User.token });
  check(
    "dashboard do motorista sem custo de combustível",
    dashboardMot.status === 200 && dashboardMot.json.kpis.fuelCost === null,
    `status=${dashboardMot.status}`
  );

  // Viagens: atribuição e IDOR
  const travelNoDriver = await req("POST", "/api/travels", {
    token: gestor.token,
    body: { vehicle_id: vehicleId, origin: "Palmas, TO", destination: "Gurupi, TO", distance_km: 200 },
  });
  check("gestor sem driver_id não atribui qualquer um", travelNoDriver.status === 400, `status=${travelNoDriver.status}`);

  const travel1 = await req("POST", "/api/travels", {
    token: gestor.token,
    body: {
      vehicle_id: vehicleId,
      driver_id: driver1.id,
      origin: "Palmas, TO",
      destination: "Gurupi, TO",
      distance_km: 200,
      cost: 500,
    },
  });
  check("criar viagem (gestor atribui motorista)", travel1.status === 201, `status=${travel1.status} ${JSON.stringify(travel1.json)}`);
  const travel2 = await req("POST", "/api/travels", {
    token: gestor.token,
    body: {
      vehicle_id: vehicleId,
      driver_id: driver2.id,
      origin: "Palmas, TO",
      destination: "Porto Nacional, TO",
      distance_km: 60,
    },
  });
  check("criar viagem do motorista 2", travel2.status === 201);

  const travelsMot1 = await req("GET", "/api/travels", { token: mot1User.token });
  check(
    "motorista lista só as próprias viagens, sem custo",
    travelsMot1.status === 200 &&
      travelsMot1.json.every((t) => t.driver_id === driver1.id) &&
      travelsMot1.json.every((t) => !("cost" in t)) &&
      travelsMot1.json.some((t) => t.id === travel1.json.id)
  );
  const idorUpdate = await req("PUT", `/api/travels/${travel2.json.id}`, {
    token: mot1User.token,
    body: { status: "completed" },
  });
  check("IDOR: motorista não altera viagem de outro", idorUpdate.status === 403, `status=${idorUpdate.status}`);
  const ownUpdate = await req("PUT", `/api/travels/${travel1.json.id}`, {
    token: mot1User.token,
    body: { status: "in_progress" },
  });
  check("motorista altera a própria viagem", ownUpdate.status === 200 && ownUpdate.json.status === "in_progress");
  const reassign = await req("PUT", `/api/travels/${travel1.json.id}`, {
    token: mot1User.token,
    body: { driver_id: driver2.id },
  });
  check("motorista não reatribui viagem", reassign.status === 403);
  const createForOther = await req("POST", "/api/travels", {
    token: mot1User.token,
    body: { vehicle_id: vehicleId, driver_id: driver2.id, origin: "A", destination: "B" },
  });
  check("motorista não cria viagem para outro", createForOther.status === 403);

  // Manutenção CRUD completo
  const maint = await req("POST", "/api/maintenance", {
    token: gestor.token,
    body: {
      vehicle_id: vehicleId,
      type: "preventive",
      description: "Troca de óleo (teste)",
      cost: 300,
      scheduled_at: new Date(Date.now() + 86400000).toISOString(),
    },
  });
  check("criar manutenção", maint.status === 201, `status=${maint.status} ${JSON.stringify(maint.json)}`);
  const maintUpd = await req("PUT", `/api/maintenance/${maint.json.id}`, {
    token: gestor.token,
    body: { cost: 350, description: "Troca de óleo e filtro (teste)" },
  });
  check("atualizar manutenção", maintUpd.status === 200 && Number(maintUpd.json.cost) === 350);
  const maintBad = await req("POST", "/api/maintenance", {
    token: gestor.token,
    body: { vehicle_id: vehicleId, type: "xpto", description: "x", scheduled_at: "ontem" },
  });
  check("manutenção inválida negada", maintBad.status === 400);
  const maintDel = await req("DELETE", `/api/maintenance/${maint.json.id}`, { token: gestor.token });
  check("excluir manutenção", maintDel.status === 204, `status=${maintDel.status}`);
  const maintGone = await req("GET", `/api/maintenance/${maint.json.id}`, { token: gestor.token });
  check("manutenção excluída some", maintGone.status === 404);

  // Combustível CRUD completo + posse
  const fuel = await req("POST", "/api/fuel", {
    token: mot1User.token,
    body: { vehicle_id: vehicleId, liters: 40, cost: 240, mileage_at_fill: 10200, station: "Posto Teste" },
  });
  check("motorista registra próprio abastecimento", fuel.status === 201 && fuel.json.driver_id === driver1.id, `status=${fuel.status} ${JSON.stringify(fuel.json)}`);
  const fuelForOther = await req("POST", "/api/fuel", {
    token: mot1User.token,
    body: { vehicle_id: vehicleId, driver_id: driver2.id, liters: 10, cost: 60, mileage_at_fill: 10250 },
  });
  check("motorista não registra para outro", fuelForOther.status === 403);
  const fuelUpd = await req("PUT", `/api/fuel/${fuel.json.id}`, {
    token: gestor.token,
    body: { cost: 250 },
  });
  check("atualizar abastecimento (gestor)", fuelUpd.status === 200 && Number(fuelUpd.json.cost) === 250);
  const fuelUpdDriver = await req("PUT", `/api/fuel/${fuel.json.id}`, {
    token: mot1User.token,
    body: { cost: 1 },
  });
  check("motorista não edita abastecimento", fuelUpdDriver.status === 403);
  const fuelDel = await req("DELETE", `/api/fuel/${fuel.json.id}`, { token: gestor.token });
  check("excluir abastecimento (gestor)", fuelDel.status === 204);

  // Upload protegido
  const png = Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
    "hex"
  );
  const form = new FormData();
  form.append("file", new Blob([png], { type: "image/png" }), "teste.png");
  form.append("entityType", "generic");
  const upload = await req("POST", "/api/uploads", { token: gestor.token, form });
  check("upload autenticado", upload.status === 201 && !!upload.json.path, `status=${upload.status} ${upload.text}`);
  const uploadPath = upload.json.path;
  const fileNoAuth = await req("GET", uploadPath);
  check("arquivo sem auth negado", fileNoAuth.status === 401, `status=${fileNoAuth.status}`);
  const fileAuth = await fetch(`${BASE}${uploadPath}`, {
    headers: { Authorization: `Bearer ${gestor.token}` },
  });
  check("arquivo com auth ok", fileAuth.status === 200, `status=${fileAuth.status}`);
  const traversal = await req("GET", "/uploads/..%2F..%2Fpackage.json", { token: gestor.token });
  check("path traversal negado", [400, 404].includes(traversal.status), `status=${traversal.status}`);

  // Swagger em produção é testado à parte; aqui (test) deve responder
  const swagger = await req("GET", "/api-docs.json");
  check("swagger fora de produção responde", swagger.status === 200);

  // Socket.IO: sem token recusa, com token de gestor conecta
  try {
    const { createRequire } = await import("module");
    const requireCjs = createRequire(import.meta.url);
    const { io } = requireCjs(
      "../../frontend/node_modules/socket.io-client/dist/socket.io.js"
    );
    const noAuthResult = await new Promise((resolve) => {
      const s = io(BASE, { transports: ["websocket"], reconnection: false, timeout: 3000 });
      s.on("connect", () => { s.close(); resolve("connected"); });
      s.on("connect_error", () => { s.close(); resolve("error"); });
      setTimeout(() => { s.close(); resolve("timeout"); }, 4000);
    });
    check("socket sem JWT recusado", noAuthResult === "error", noAuthResult);
    const authResult = await new Promise((resolve) => {
      const s = io(BASE, {
        transports: ["websocket"],
        reconnection: false,
        timeout: 3000,
        auth: { token: gestor.token },
      });
      s.on("connect", () => { s.close(); resolve("connected"); });
      s.on("connect_error", () => { s.close(); resolve("error"); });
      setTimeout(() => { s.close(); resolve("timeout"); }, 4000);
    });
    check("socket com JWT de gestor conecta", authResult === "connected", authResult);
  } catch (e) {
    check("socket.io-client disponível para prova", false, String(e));
  }

  // Logout revoga token
  const relogin = await login(gestor.email, PW);
  const tokenToRevoke = relogin.json.token;
  const meBefore = await req("GET", "/api/auth/me", { token: tokenToRevoke });
  check("token válido antes do logout", meBefore.status === 200);
  const logout = await req("POST", "/api/auth/logout", { token: tokenToRevoke });
  check("logout 200", logout.status === 200);
  const meAfter = await req("GET", "/api/auth/me", { token: tokenToRevoke });
  check("token revogado após logout", meAfter.status === 401, `status=${meAfter.status}`);

  // Limpeza dos registros de teste criados (viagens/motoristas/veículo)
  await req("DELETE", `/api/travels/${travel1.json.id}`, { token: gestor.token });
  await req("DELETE", `/api/travels/${travel2.json.id}`, { token: gestor.token });
  const delDriver = await req("DELETE", `/api/drivers/${driver2.id}`, { token: admin });
  check("excluir motorista (admin)", delDriver.status === 204, `status=${delDriver.status}`);
  await req("DELETE", `/api/drivers/${driver1.id}`, { token: admin });
  const delVehicle = await req("DELETE", `/api/vehicles/${vehicleId}`, { token: admin });
  check("excluir veículo (admin)", delVehicle.status === 204, `status=${delVehicle.status}`);

  console.log(`\nRESULTADO: ${passed} ok, ${failed} falha(s)`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error("Prova abortou:", err);
  process.exit(1);
});
