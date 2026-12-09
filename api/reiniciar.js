const { sanitizeClientId, readRoomSnapshot, saveState } = require("../lib/store");
const { applyCors, getRoomFromReq, parseJsonBody, sendJson } = require("../lib/http");

module.exports = async function handler(req, res) {
  if (applyCors(req, res)) return;

  if (req.method !== "POST") {
    return sendJson(res, 405, { erro: "Method not allowed" });
  }

  try {
    const { reqUrl, room } = getRoomFromReq(req);
    const body = await parseJsonBody(req).catch(() => ({}));
    const clientId = sanitizeClientId(
      body.clientId ?? req.query?.clientId ?? reqUrl.searchParams.get("clientId")
    );
    const { state: current, onlineCount } = await readRoomSnapshot(room, clientId);

    if (current.enviando) {
      return sendJson(res, 409, {
        erro: "Aguarde o Mestre terminar de responder antes de reiniciar.",
        state: { ...current, onlineCount },
      });
    }

    const nextState = await saveState(
      room,
      {
        text: "",
        historico: [],
        confirmacoes: [],
        enviando: false,
        mensagemPendente: "",
        ultimoErro: "",
        updatedAt: Date.now(),
        updatedBy: "__system__",
      },
      current.version
    );

    return sendJson(res, 200, { state: { ...nextState, onlineCount } });
  } catch (err) {
    return sendJson(res, 500, { erro: err.message || "Internal server error" });
  }
};
