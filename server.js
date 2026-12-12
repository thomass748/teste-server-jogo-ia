import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "./api/_lib/env.js";

import authRegistrar from "./api/auth/registrar.js";
import authLogin from "./api/auth/login.js";
import authMe from "./api/auth/me.js";
import salasMinhas from "./api/salas/minhas.js";
import salasCriar from "./api/salas/criar.js";
import salasEntrar from "./api/salas/entrar.js";
import salasEstado from "./api/salas/estado.js";
import salasCriarMundo from "./api/salas/criar-mundo.js";
import salasContinuarMundo from "./api/salas/continuar-mundo.js";
import salasSairPresenca from "./api/salas/sair-presenca.js";
import personagemSalvar from "./api/personagem/salvar.js";
import roleplayAcao from "./api/roleplay/acao.js";
import roleplayNarracao from "./api/roleplay/narracao.js";
import roleplayRascunho from "./api/roleplay/rascunho.js";

loadEnv();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, "public");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon"
};

const API_ROUTES = new Map([
  ["/api/auth/registrar", authRegistrar],
  ["/api/auth/login", authLogin],
  ["/api/auth/me", authMe],
  ["/api/salas/minhas", salasMinhas],
  ["/api/salas/criar", salasCriar],
  ["/api/salas/entrar", salasEntrar],
  ["/api/salas/estado", salasEstado],
  ["/api/salas/criar-mundo", salasCriarMundo],
  ["/api/salas/continuar-mundo", salasContinuarMundo],
  ["/api/salas/sair-presenca", salasSairPresenca],
  ["/api/personagem/salvar", personagemSalvar],
  ["/api/roleplay/acao", roleplayAcao],
  ["/api/roleplay/narracao", roleplayNarracao],
  ["/api/roleplay/rascunho", roleplayRascunho]
]);

function serveStatic(req, res, pathname) {
  const targetPath = pathname === "/" ? "/index.html" : pathname;
  const normalized = path.normalize(targetPath).replace(/^(\.\.(\/|\\|$))+/, "");
  let fullPath = path.join(PUBLIC_DIR, normalized);

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.statusCode = 403;
    res.end("Acesso negado");
    return;
  }

  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    fullPath = path.join(PUBLIC_DIR, "index.html");
  }

  const ext = path.extname(fullPath).toLowerCase();
  const mime = MIME_TYPES[ext] || "application/octet-stream";

  fs.readFile(fullPath, (err, data) => {
    if (err) {
      res.statusCode = 500;
      res.end("Erro ao carregar arquivo estático.");
      return;
    }
    res.statusCode = 200;
    res.setHeader("Content-Type", mime);
    res.end(data);
  });
}

export function createAppServer() {
  return http.createServer(async (req, res) => {
    const parsedUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = parsedUrl.pathname.replace(/\/$/, "") || "/";

    const salaMatch = pathname.match(/^\/api\/sala\/([^/]+)$/);
    if (salaMatch) {
      const queryObj = Object.fromEntries(parsedUrl.searchParams.entries());
      queryObj.codigo = decodeURIComponent(salaMatch[1]);
      req.query = queryObj;
      return salasEstado(req, res);
    }

    if (API_ROUTES.has(pathname)) {
      req.query = Object.fromEntries(parsedUrl.searchParams.entries());
      return API_ROUTES.get(pathname)(req, res);
    }

    if (pathname.startsWith("/api/")) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ erro: `Rota de API não encontrada: ${pathname}` }));
      return;
    }

    return serveStatic(req, res, pathname);
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const PORT = Number(process.env.PORT || 3000);
  const server = createAppServer();
  server.listen(PORT, () => {
    console.log(`\n[RPG Online V2] Servidor rodando em http://localhost:${PORT}`);
    if (!process.env.DATABASE_URL || process.env.DATABASE_URL.includes("SEU_PROJETO")) {
      console.warn(
        "[AVISO] Configure DATABASE_URL no arquivo .env com a URL do seu Supabase antes de testar.\n"
      );
    }
  });
}
