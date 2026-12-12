import pg from "pg";
import { loadEnv } from "./env.js";

loadEnv();

const { Pool } = pg;
let pool = null;

function shouldUseSsl(connectionString) {
  if (process.env.DB_SSL === "false") return false;
  if (process.env.DB_SSL === "true") return true;
  if (!connectionString) return false;
  return (
    connectionString.includes("supabase") ||
    connectionString.includes("neon.tech") ||
    connectionString.includes("sslmode=require") ||
    process.env.NODE_ENV === "production"
  );
}

export function getPool() {
  if (pool) return pool;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || connectionString.includes("SEU_PROJETO")) {
    throw new Error(
      "DATABASE_URL não configurada. Abra o arquivo .env e cole a URL do PostgreSQL do seu Supabase."
    );
  }

  pool = new Pool({
    connectionString,
    ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : false,
    max: 5,
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 10000
  });

  pool.on("error", (err) => {
    console.error("[DB] Erro inesperado no pool PostgreSQL:", err.message);
  });

  return pool;
}

export async function query(text, params = []) {
  return getPool().query(text, params);
}

export async function withTransaction(callback) {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      // ignora erro secundário de rollback
    }
    throw err;
  } finally {
    client.release();
  }
}
