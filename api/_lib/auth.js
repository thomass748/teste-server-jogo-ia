import crypto from "node:crypto";
import { loadEnv } from "./env.js";
import { HttpError } from "./http.js";
import { query } from "./db.js";

loadEnv();

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SCRYPT_KEYLEN = 64;

function getAuthSecret() {
  return process.env.AUTH_SECRET || "dev-fallback-secret-rpg-online-v2-troque-no-env";
}

export function hashSenha(senha) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(senha, salt, SCRYPT_KEYLEN).toString("hex");
  return `${salt}:${hash}`;
}

export function verificarSenha(senha, senhaHashArmazenada) {
  if (!senhaHashArmazenada || !senhaHashArmazenada.includes(":")) return false;
  const [salt, hashHex] = senhaHashArmazenada.split(":");
  if (!salt || !hashHex) return false;

  const derived = crypto.scryptSync(senha, salt, SCRYPT_KEYLEN);
  const stored = Buffer.from(hashHex, "hex");
  if (derived.length !== stored.length) return false;

  return crypto.timingSafeEqual(derived, stored);
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(str) {
  const padded =
    str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4);
  return Buffer.from(padded, "base64").toString("utf8");
}

function assinar(payloadB64) {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(payloadB64)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function gerarToken(usuario) {
  const payload = {
    sub: usuario.id,
    nome_usuario: usuario.nome_usuario,
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS
  };
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  return `${payloadB64}.${assinar(payloadB64)}`;
}

export function validarToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, signature] = parts;
  const expected = assinar(payloadB64);

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(payloadB64));
    if (!payload.sub || !payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function extrairToken(req) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization || "";
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function requireAuth(req) {
  const token = extrairToken(req);
  const payload = validarToken(token);
  if (!payload) {
    throw new HttpError(401, "Sessão inválida ou expirada. Faça login novamente.");
  }

  const { rows } = await query("SELECT id, nome_usuario FROM usuarios WHERE id = $1", [
    payload.sub
  ]);

  if (rows.length === 0) {
    throw new HttpError(401, "Usuário não encontrado. Faça login novamente.");
  }

  return rows[0];
}

export function validarCredenciaisEntrada(nomeUsuario, senha) {
  const nome = typeof nomeUsuario === "string" ? nomeUsuario.trim() : "";
  const pass = typeof senha === "string" ? senha : "";

  if (nome.length < 3 || nome.length > 60) {
    throw new HttpError(400, "O nome de usuário deve ter entre 3 e 60 caracteres.");
  }
  if (!/^[a-zA-Z0-9À-ÿ._ -]+$/.test(nome)) {
    throw new HttpError(
      400,
      "Use apenas letras, números, espaços, ponto, hífen ou underline no nome de usuário."
    );
  }
  if (pass.length < 4 || pass.length > 100) {
    throw new HttpError(400, "A senha deve ter pelo menos 4 caracteres.");
  }

  return { nomeUsuario: nome, senha: pass };
}
