import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { query } from "../src/database/connection";
import { validateStrongPassword } from "../src/utils/validators";

dotenv.config();

/**
 * Redefine o admin usando senha forte vinda do ambiente.
 * Uso: RESET_ADMIN_PASSWORD='...' npm run db:reset-admin
 * A senha nunca é impressa nem tem valor padrão no código.
 */
async function main() {
  const adminEmail = (process.env.RESET_ADMIN_EMAIL || "admin@fleetai.com")
    .trim()
    .toLowerCase();
  const adminPassword =
    process.env.RESET_ADMIN_PASSWORD || process.env.SEED_ADMIN_PASSWORD || "";
  const check = validateStrongPassword(adminPassword);
  if (!check.valid) {
    console.error(
      `Defina RESET_ADMIN_PASSWORD com senha forte. ${check.message ?? ""}`
    );
    process.exit(1);
  }
  const hash = await bcrypt.hash(adminPassword, 10);
  await query(
    `INSERT INTO users (name, email, password_hash, role, status)
     VALUES ($1, $2, $3, 'administrador', 'approved')
     ON DUPLICATE KEY UPDATE
       password_hash = VALUES(password_hash),
       role = 'administrador',
       status = 'approved'`,
    ["System Administrator", adminEmail, hash]
  );
  console.log(`Admin redefinido: ${adminEmail} (senha não exibida).`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
