const { gerarRespostaMestre } = require("../lib/rpg");
const {
  MAX_TEXT_LENGTH,
  sanitizeClientId,
  readRoomSnapshot,
  saveState,
} = require("../lib/store");
const { applyCors, getRoomFromReq, parseJsonBody, sendJson, narrarMensagem } = require("../lib/http");

module.exports = async function handler(req, res) {
  if (applyCors(req, res)) return;

  if (req.method !== "POST") {
    return sendJson(res, 405, { erro: "Method not allowed" });
  }

  try {
    const { room } = getRoomFromReq(req);
    const body = await parseJsonBody(req);
    const clientId = sanitizeClientId(body.clientId);

    if (!clientId) {
      return sendJson(res, 400, { erro: "Identificador do jogador ausente." });
    }

    const baseVersion = Number(body.baseVersion) || 0;
    const { state: current, activeIds, onlineCount } = await readRoomSnapshot(room, clientId);
    const requiredConfirmations = Math.max(1, onlineCount);

    if (body.action === "cancelar") {
      if (current.enviando) {
        return sendJson(res, 409, {
          erro: "A mensagem já está sendo enviada para o Mestre.",
          state: { ...current, onlineCount },
        });
      }

      const nextConfirmacoes = current.confirmacoes.filter((id) => id !== clientId);
      const nextState = await saveState(
        room,
        {
          ...current,
          confirmacoes: nextConfirmacoes,
          updatedAt: Date.now(),
          updatedBy: clientId,
          ultimoErro: "",
        },
        baseVersion
      );

      return sendJson(res, 200, {
        status: "cancelado",
        state: { ...nextState, onlineCount },
      });
    }

    if (current.enviando) {
      return sendJson(res, 200, {
        status: "enviando",
        state: { ...current, onlineCount },
      });
    }

    const text = typeof body.text === "string" ? body.text : current.text;
    if (!text.trim()) {
      return sendJson(res, 400, { erro: "Escreva uma mensagem antes de enviar." });
    }
    if (text.length > MAX_TEXT_LENGTH) {
      return sendJson(res, 413, { erro: "Texto muito grande." });
    }

    const textChanged = text !== current.text;
    const activeSet = new Set(activeIds);
    const baseConfirmacoes = textChanged
      ? []
      : current.confirmacoes.filter((id) => activeSet.has(id));

    if (!baseConfirmacoes.includes(clientId)) {
      baseConfirmacoes.push(clientId);
    }

    if (baseConfirmacoes.length < requiredConfirmations) {
      const waitingState = await saveState(
        room,
        {
          ...current,
          text,
          confirmacoes: baseConfirmacoes,
          updatedAt: Date.now(),
          updatedBy: clientId,
          ultimoErro: "",
        },
        baseVersion
      );

      return sendJson(res, 200, {
        status: "aguardando",
        state: { ...waitingState, onlineCount },
      });
    }

    // Todos os jogadores online clicaram em Enviar: marca como enviando antes de chamar o Gemini
    const mensagemJogador = text.trim();
    const sendingState = await saveState(
      room,
      {
        ...current,
        text,
        confirmacoes: baseConfirmacoes,
        enviando: true,
        mensagemPendente: mensagemJogador,
        ultimoErro: "",
        updatedAt: Date.now(),
        updatedBy: "__system__",
      },
      baseVersion
    );

    try {
      const resposta = await gerarRespostaMestre(sendingState.historico, mensagemJogador);
      const nextHistorico = [
        ...sendingState.historico,
        { autor: "jogador", texto: mensagemJogador },
        { autor: "mestre", texto: resposta },
      ];



      narrarMensagem(resposta)




      const finalState = await saveState(
        room,
        {
          text: "",
          historico: nextHistorico,
          confirmacoes: [],
          enviando: false,
          mensagemPendente: "",
          ultimoErro: "",
          updatedAt: Date.now(),
          updatedBy: "__system__",
        },
        sendingState.version
      );

      return sendJson(res, 200, {
        status: "enviado",
        resposta,
        state: { ...finalState, onlineCount },
      });
    } catch (aiErr) {
      console.error("DETALHE DO ERRO NA CONVERSA:", aiErr);
      const erroMsg = aiErr.message || "Falha ao conversar com o Mestre.";
      const errorState = await saveState(
        room,
        {
          ...sendingState,
          confirmacoes: [],
          enviando: false,
          mensagemPendente: "",
          ultimoErro: erroMsg,
          updatedAt: Date.now(),
          updatedBy: "__system__",
        },
        sendingState.version
      );

      return sendJson(res, 500, {
        erro: erroMsg,
        state: { ...errorState, onlineCount },
      });
    }
  } catch (err) {
    const status = err.message === "Payload too large" ? 413 : 500;
    return sendJson(res, status, { erro: err.message || "Internal server error" });
  }
};
