const MAX_TEXT_LENGTH = 500_000;
const PRESENCE_TTL_MS = 8_000;

if (!globalThis.__rpgRoomStore) {
  globalThis.__rpgRoomStore = new Map();
}
if (!globalThis.__rpgPresenceStore) {
  globalThis.__rpgPresenceStore = new Map();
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

function sanitizeClientId(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().slice(0, 64);
}

function parseHgetall(raw) {
  const map = {};
  if (Array.isArray(raw)) {
    for (let i = 0; i + 1 < raw.length; i += 2) {
      map[raw[i]] = Number(raw[i + 1]) || 0;
    }
  } else if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw)) {
      map[k] = Number(v) || 0;
    }
  }
  return map;
}

function normalizeState(raw = {}) {
  const historico = Array.isArray(raw.historico)
    ? raw.historico.filter(
        (item) =>
          item &&
          (item.autor === "jogador" || item.autor === "mestre") &&
          typeof item.texto === "string"
      )
    : [];

  const confirmacoes = Array.isArray(raw.confirmacoes)
    ? Array.from(
        new Set(
          raw.confirmacoes
            .filter((id) => typeof id === "string" && id.trim())
            .map((id) => id.slice(0, 64))
        )
      )
    : [];

  return {
    text: typeof raw.text === "string" ? raw.text : "",
    version: Number(raw.version) || 0,
    updatedAt: Number(raw.updatedAt) || 0,
    updatedBy: typeof raw.updatedBy === "string" ? raw.updatedBy.slice(0, 64) : "",
    historico,
    confirmacoes,
    enviando: Boolean(raw.enviando),
    mensagemPendente: typeof raw.mensagemPendente === "string" ? raw.mensagemPendente : "",
    ultimoErro: typeof raw.ultimoErro === "string" ? raw.ultimoErro : "",
  };
}

function getMemoryPresenceMap(room) {
  let map = globalThis.__rpgPresenceStore.get(room);
  if (!map) {
    map = new Map();
    globalThis.__rpgPresenceStore.set(room, map);
  }
  return map;
}

function computeActiveIds(entries, now) {
  const active = [];
  const expired = [];
  for (const [id, lastSeen] of entries) {
    if (now - lastSeen <= PRESENCE_TTL_MS) {
      active.push(id);
    } else {
      expired.push(id);
    }
  }
  return { active, expired };
}

async function readRoomSnapshot(room, rawClientId = "") {
  const clientId = sanitizeClientId(rawClientId);
  const now = Date.now();
  const redis = getRedisConfig();

  let state;
  let activeIds;

  if (redis) {
    const verKey = `rpgchat:ver:${room}`;
    const valKey = `rpgchat:val:${room}`;
    const presKey = `rpgchat:presence:${room}`;

    const cmds = [
      ["GET", verKey],
      ["GET", valKey],
    ];
    if (clientId) {
      cmds.push(["HSET", presKey, clientId, String(now)]);
      cmds.push(["EXPIRE", presKey, "60"]);
    }
    cmds.push(["HGETALL", presKey]);

    const results = await redisPipeline(redis, cmds);
    const verRes = results[0];
    const valRes = results[1];
    const presRes = results[results.length - 1];

    const version = Number.parseInt(verRes?.result ?? "0", 10) || 0;
    let parsed = {};
    if (typeof valRes?.result === "string" && valRes.result.length > 0) {
      try {
        parsed = JSON.parse(valRes.result) || {};
      } catch {
        parsed = {};
      }
    }

    state = { ...normalizeState({ ...parsed, version }), storage: "redis" };

    const presObj = parseHgetall(presRes?.result);
    if (clientId) presObj[clientId] = now;
    const { active, expired } = computeActiveIds(Object.entries(presObj), now);
    activeIds = active;

    if (expired.length > 0) {
      await redisPipeline(redis, [["HDEL", presKey, ...expired]]).catch(() => {});
    }
  } else {
    const existing = globalThis.__rpgRoomStore.get(room);
    state = { ...normalizeState(existing || {}), storage: "memory" };

    const map = getMemoryPresenceMap(room);
    if (clientId) {
      map.set(clientId, now);
    }
    const { active, expired } = computeActiveIds(map.entries(), now);
    for (const id of expired) {
      map.delete(id);
    }
    activeIds = active;
  }

  const onlineCount = Math.max(activeIds.length, clientId ? 1 : 0, 1);

  // Remove confirmações de jogadores que saíram/expiraram e evita travamento se atingir >= onlineCount
  if (!state.enviando && state.confirmacoes.length > 0) {
    const activeSet = new Set(activeIds);
    const filtered = state.confirmacoes.filter((id) => activeSet.has(id));
    if (filtered.length !== state.confirmacoes.length || filtered.length >= onlineCount) {
      const nextConfirmacoes = filtered.length >= onlineCount ? [] : filtered;
      state = await saveState(
        room,
        {
          ...state,
          confirmacoes: nextConfirmacoes,
          updatedBy: "__system__",
          updatedAt: now,
        },
        state.version
      );
    }
  }

  return { state, activeIds, onlineCount };
}

async function removePresence(room, rawClientId) {
  const clientId = sanitizeClientId(rawClientId);
  if (!clientId) return readRoomSnapshot(room);

  const now = Date.now();
  const redis = getRedisConfig();

  if (redis) {
    const presKey = `rpgchat:presence:${room}`;
    await redisPipeline(redis, [["HDEL", presKey, clientId]]).catch(() => {});
  } else {
    const map = getMemoryPresenceMap(room);
    map.delete(clientId);
  }

  return readRoomSnapshot(room);
}

async function readState(room) {
  const { state } = await readRoomSnapshot(room);
  return state;
}

async function saveState(room, nextData, baseVersion = 0) {
  const normalized = normalizeState(nextData);
  const redis = getRedisConfig();

  if (redis) {
    const verKey = `rpgchat:ver:${room}`;
    const valKey = `rpgchat:val:${room}`;
    const { version: _ignored, ...rest } = normalized;
    const payload = JSON.stringify(rest);

    const [incrRes] = await redisPipeline(redis, [
      ["INCR", verKey],
      ["SET", valKey, payload],
    ]);

    const version = Number.parseInt(incrRes?.result ?? "1", 10) || 1;
    return { ...normalized, version, storage: "redis" };
  }

  const existing = globalThis.__rpgRoomStore.get(room);
  const currentVer = existing ? existing.version : 0;
  const version = Math.max(currentVer, Number(baseVersion) || 0) + 1;
  const next = { ...normalized, version };
  globalThis.__rpgRoomStore.set(room, next);
  return { ...next, storage: "memory" };
}

module.exports = {
  MAX_TEXT_LENGTH,
  PRESENCE_TTL_MS,
  sanitizeRoom,
  sanitizeClientId,
  readRoomSnapshot,
  removePresence,
  readState,
  saveState,
};
