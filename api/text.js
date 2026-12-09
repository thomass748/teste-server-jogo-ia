const {
  MAX_TEXT_LENGTH,
  sanitizeClientId,
  readRoomSnapshot,
  removePresence,
  saveState,
} = require("../lib/store");
const { applyCors, getRoomFromReq, parseJsonBody, sendJson } = require("../lib/http");

module.exports = async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const { reqUrl, room } = getRoomFromReq(req);

    if (req.method === "GET") {
      const sinceRaw = req.query?.since ?? reqUrl.searchParams.get("since");
      const since =
        sinceRaw !== null && sinceRaw !== undefined ? Number.parseInt(sinceRaw, 10) : -1;
      const clientId = sanitizeClientId(req.query?.clientId ?? reqUrl.searchParams.get("clientId"));

      const { state, onlineCount } = await readRoomSnapshot(room, clientId);

      if (!Number.isNaN(since) && since >= 0 && state.version === since) {
        return sendJson(res, 200, {
          unchanged: true,
          version: state.version,
          onlineCount,
          storage: state.storage,
        });
      }

      return sendJson(res, 200, { ...state, onlineCount });
    }

    if (req.method === "POST") {
      const body = await parseJsonBody(req);
      const clientId = sanitizeClientId(body.clientId);
      const baseVersion = Number(body.baseVersion) || 0;

      if (body.leave === true) {
        if (typeof body.text === "string" && body.text.length <= MAX_TEXT_LENGTH) {
          const { state: current } = await readRoomSnapshot(room, clientId);
          if (!current.enviando && body.text !== current.text) {
            await saveState(
              room,
              {
                ...current,
                text: body.text,
                updatedAt: Date.now(),
                updatedBy: clientId,
                confirmacoes: [],
                ultimoErro: "",
              },
              baseVersion
            );
          }
        }
        const { onlineCount } = await removePresence(room, clientId);
        return sendJson(res, 200, { ok: true, onlineCount });
      }

      if (typeof body.text !== "string") {
        return sendJson(res, 400, { error: "Campo 'text' inválido." });
      }
      if (body.text.length > MAX_TEXT_LENGTH) {
        return sendJson(res, 413, { error: "Texto muito grande." });
      }

      const { state: current, onlineCount } = await readRoomSnapshot(room, clientId);

      if (current.enviando) {
        return sendJson(res, 409, {
          error: "O Mestre está narrando no momento.",
          state: { ...current, onlineCount },
        });
      }

      // Ignora um POST atrasado se uma ação de sistema (envio/reinício) já avançou a versão
      if (current.updatedBy === "__system__" && baseVersion < current.version) {
        return sendJson(res, 200, { ...current, onlineCount });
      }

      // Ignora um POST atrasado do mesmo cliente se ele já confirmou outro texto mais recente
      if (
        clientId &&
        current.confirmacoes.includes(clientId) &&
        body.text !== current.text &&
        baseVersion < current.version
      ) {
        return sendJson(res, 200, { ...current, onlineCount });
      }

      const textChanged = body.text !== current.text;
      const nextState = await saveState(
        room,
        {
          ...current,
          text: body.text,
          updatedAt: Date.now(),
          updatedBy: clientId,
          confirmacoes: textChanged ? [] : current.confirmacoes,
          ultimoErro: "",
        },
        baseVersion
      );

      return sendJson(res, 200, { ...nextState, onlineCount });
    }

    return sendJson(res, 405, { error: "Method not allowed" });
  } catch (err) {
    const status = err.message === "Payload too large" ? 413 : 500;
    return sendJson(res, status, { error: err.message || "Internal server error" });
  }
};
