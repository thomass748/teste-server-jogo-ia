const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const inicioHandler = require("./api/inicio");
const textHandler = require("./api/text");
const enviarHandler = require("./api/enviar");
const narracaoHandler = require("./api/narracao");
const reiniciarHandler = require("./api/reiniciar");

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

const API_ROUTES = {
  "/api/inicio": inicioHandler,
  "/api/text": textHandler,
  "/api/enviar": enviarHandler,
  "/api/narracao": narracaoHandler,
  "/api/reiniciar": reiniciarHandler,
};

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  const apiHandler = API_ROUTES[reqUrl.pathname];
  if (apiHandler) {
    return apiHandler(req, res);
  }

  const relPath = reqUrl.pathname === "/" ? "/index.html" : reqUrl.pathname;
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.statusCode = 403;
    return res.end("Forbidden");
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === "ENOENT") {
        fs.readFile(path.join(PUBLIC_DIR, "index.html"), (indexErr, indexHtml) => {
          if (indexErr) {
            res.statusCode = 404;
            return res.end("Not found");
          }
          res.statusCode = 200;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(indexHtml);
        });
        return;
      }
      res.statusCode = 500;
      return res.end("Internal Server Error");
    }

    const ext = path.extname(filePath).toLowerCase();
    res.statusCode = 200;
    res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
