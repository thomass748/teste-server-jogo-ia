const { EdgeTTS } = require("node-edge-tts");
const { applyCors, parseJsonBody, sendJson } = require("../lib/http");

const MAX_NARRATION_LENGTH = 5_000;

module.exports = async function handler(req, res) {
  if (applyCors(req, res)) return;

  if (req.method !== "POST") {
    return sendJson(res, 405, { erro: "Method not allowed" });
  }

  try {
    const body = await parseJsonBody(req);
    const texto = typeof body.text === "string"
      ? body.text.replace(/[*_#`~>]/g, "").replace(/\s+/g, " ").trim()
      : "";

    if (!texto) {
      return sendJson(res, 400, { erro: "Texto para narração ausente." });
    }
    if (texto.length > MAX_NARRATION_LENGTH) {
      return sendJson(res, 413, { erro: "Texto muito grande para narração." });
    }

    const tts = new EdgeTTS({
      voice: "pt-BR-AntonioNeural",
      lang: "pt-BR",
      outputFormat: "audio-24khz-48kbitrate-mono-mp3",
      pitch: "-10%",
      rate: "-5%",
    });

    const audio = [];
    for await (const chunk of tts.streamAudio(texto)) {
      if (Buffer.isBuffer(chunk)) audio.push(chunk);
    }

    if (audio.length === 0) {
      throw new Error("O serviço de voz não retornou áudio.");
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    return res.end(Buffer.concat(audio));
  } catch (err) {
    console.error("Falha ao gerar narração:", err);
    return sendJson(res, 500, { erro: err.message || "Falha ao gerar narração." });
  }
};
