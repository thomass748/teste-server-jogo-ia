const MAX_TEXT_LENGTH = 500_000;

// Fallback em memória (persiste apenas enquanto a instância estiver ativa)
if (!globalThis.__sharedTextStore) {
  globalThis.__sharedTextStore = new Map();
}

function getRedisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

async function redisPipeline(config, commands) {
  const response = await fetch(`${config.url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
  });

  if (!response.ok) {
    throw new Error(`Redis REST error: ${response.status}`);
  }

  return response.json();
}

function sanitizeRoom(raw) {
  if (typeof raw !== "string" || !raw.trim()) return "global";
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  return cleaned || "global";
}

async function readState(room) {
  const redis = getRedisConfig();
  if (redis) {
    const verKey = `sharedtext:ver:${room}`;
    const valKey = `sharedtext:val:${room}`;
    const [verRes, valRes] = await redisPipeline(redis, [
      ["GET", verKey],
      ["GET", valKey],
    ]);

    const version = Number.parseInt(verRes?.result ?? "0", 10) || 0;
    let parsed = { text: "", updatedAt: 0, updatedBy: "" };

    if (typeof valRes?.result === "string" && valRes.result.length > 0) {
      try {
        const obj = JSON.parse(valRes.result);
        parsed = {
          text: typeof obj.text === "string" ? obj.text : "",
          updatedAt: Number(obj.updatedAt) || 0,
          updatedBy: typeof obj.updatedBy === "string" ? obj.updatedBy : "",
        };
      } catch {
        parsed = { text: "", updatedAt: 0, updatedBy: "" };
      }
    }

    return { ...parsed, version, storage: "redis" };
  }

  const existing = globalThis.__sharedTextStore.get(room) || {
    text: "",
    version: 0,
    updatedAt: 0,
    updatedBy: "",
  };
  return { ...existing, storage: "memory" };
}

async function writeState(room, text, clientId, baseVersion = 0) {
  const updatedAt = Date.now();
  const updatedBy = typeof clientId === "string" ? clientId.slice(0, 64) : "";
  const redis = getRedisConfig();

  if (redis) {
    const verKey = `sharedtext:ver:${room}`;
    const valKey = `sharedtext:val:${room}`;
    const payload = JSON.stringify({ text, updatedAt, updatedBy });

    const [incrRes] = await redisPipeline(redis, [
      ["INCR", verKey],
      ["SET", valKey, payload],
    ]);

    const version = Number.parseInt(incrRes?.result ?? "1", 10) || 1;
    return { text, version, updatedAt, updatedBy, storage: "redis" };
  }

  const existing = globalThis.__sharedTextStore.get(room);
  const currentVer = existing ? existing.version : 0;
  // Garante que a versão sempre avance, mesmo após reinício em memória
  const version = Math.max(currentVer, Number(baseVersion) || 0) + 1;
  const next = { text, version, updatedAt, updatedBy };
  globalThis.__sharedTextStore.set(room, next);
  return { ...next, storage: "memory" };
}

async function parseJsonBody(req) {
  if (req.body && typeof req.body === "object") {
    return req.body;
  }
  if (typeof req.body === "string") {
    return JSON.parse(req.body || "{}");
  }

  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_TEXT_LENGTH * 2) {
      throw new Error("Payload too large");
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  res.setHeader("Pragma", "no-cache");
  res.end(JSON.stringify(data));
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  try {
    const reqUrl = new URL(req.url, "http://localhost");
    const room = sanitizeRoom(req.query?.room ?? reqUrl.searchParams.get("room"));

    if (req.method === "GET") {
      const sinceRaw = req.query?.since ?? reqUrl.searchParams.get("since");
      const since =
        sinceRaw !== null && sinceRaw !== undefined ? Number.parseInt(sinceRaw, 10) : -1;
      const state = await readState(room);

      // Se a versão do servidor for igual (ou menor, em caso de memória fria), não manda sobrescrever
      if (!Number.isNaN(since) && since >= 0 && state.version === since) {
        return sendJson(res, 200, {
          unchanged: true,
          version: state.version,
          storage: state.storage,
        });
      }

      return sendJson(res, 200, state);
    }

    if (req.method === "POST") {
      const body = await parseJsonBody(req);
      if (typeof body.text !== "string") {
        return sendJson(res, 400, { error: "Campo 'text' inválido." });
      }
      if (body.text.length > MAX_TEXT_LENGTH) {
        return sendJson(res, 413, { error: "Texto muito grande." });
      }

      const nextState = await writeState(room, body.text, body.clientId, body.baseVersion);
      return sendJson(res, 200, nextState);
    }

    return sendJson(res, 405, { error: "Method not allowed" });
  } catch (err) {
    const status = err.message === "Payload too large" ? 413 : 500;
    return sendJson(res, status, { error: err.message || "Internal server error" });
  }
};