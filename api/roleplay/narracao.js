import { EdgeTTS } from "node-edge-tts";
import { requireAuth } from "../_lib/auth.js";
import { applyCors, assertMethod, handleError, HttpError, readJsonBody, sendJson } from "../_lib/http.js";

const MAX_NARRATION_LENGTH = 5000;

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    assertMethod(req, "POST");
    await requireAuth(req);
    const body = await readJsonBody(req);

    const texto = typeof body.text === "string"
      ? body.text.replace(/[*_#`~>]/g, "").replace(/\s+/g, " ").trim()
      : "";

    if (!texto) throw new HttpError(400, "Texto para narração ausente.");
    if (texto.length > MAX_NARRATION_LENGTH) {
      throw new HttpError(413, "Texto muito grande para narração.");
    }

    const tts = new EdgeTTS({
      voice: "pt-BR-AntonioNeural",
      lang: "pt-BR",
      outputFormat: "audio-24khz-48kbitrate-mono-mp3",
      pitch: "-10%",
      rate: "-5%"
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
    return handleError(res, err);
  }
}
