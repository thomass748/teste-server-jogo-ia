export class HttpError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.details = details;
  }
}

export function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(body);
}

export function applyCors(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return true;
  }
  return false;
}

export async function readJsonBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "object") return req.body;
    if (typeof req.body === "string") {
      try {
        return req.body.trim() ? JSON.parse(req.body) : {};
      } catch {
        throw new HttpError(400, "Corpo JSON inválido.");
      }
    }
  }

  const chunks = [];
  let totalBytes = 0;
  const MAX_BYTES = 256 * 1024;

  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_BYTES) {
      throw new HttpError(413, "Payload muito grande.");
    }
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};

  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Corpo JSON inválido.");
  }
}

export function getQueryParams(req) {
  if (req.query && typeof req.query === "object") {
    return req.query;
  }
  const url = new URL(req.url || "/", "http://localhost");
  return Object.fromEntries(url.searchParams.entries());
}

export function handleError(res, err) {
  if (err instanceof HttpError) {
    return sendJson(res, err.status, {
      erro: err.message,
      ...(err.details ? { detalhes: err.details } : {})
    });
  }
  if (err && err.code === "23505") {
    return sendJson(res, 409, { erro: "Registro duplicado no banco de dados." });
  }
  if (err && err.code === "22P02") {
    return sendJson(res, 400, { erro: "Formato de identificador inválido." });
  }
  if (err && (err.code === "ENOTFOUND" || err.code === "ECONNREFUSED" || err.code === "28P01")) {
    console.error("[API/DB] Falha de conexão ao PostgreSQL:", err.message);
    return sendJson(res, 500, {
      erro: "Não foi possível conectar ao Supabase. Verifique a DATABASE_URL no arquivo .env."
    });
  }

  console.error("[API] Erro interno:", err);
  return sendJson(res, 500, {
    erro: err?.message?.includes("DATABASE_URL") ? err.message : "Erro interno no servidor."
  });
}

export function assertMethod(req, allowedMethod) {
  if (req.method !== allowedMethod) {
    throw new HttpError(405, `Método ${req.method} não permitido. Use ${allowedMethod}.`);
  }
}
