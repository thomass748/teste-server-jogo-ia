const { MAX_TEXT_LENGTH, sanitizeRoom } = require("./store");

function applyCors(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return true;
  }
  return false;
}

function getRoomFromReq(req) {
  const reqUrl = new URL(req.url, "http://localhost");
  return {
    reqUrl,
    room: sanitizeRoom(req.query?.room ?? reqUrl.searchParams.get("room")),
  };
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

async function narrarMensagem(texto) {
  const { EdgeTTS } = require('node-edge-tts');
  const sound = require('sound-play');
  const path = require('path');

  const textoLimpo = String(texto || "").replace(/[*_#`~>]/g, "").replace(/\s+/g, " ").trim();


  const tts = new EdgeTTS({
  voice: 'pt-BR-AntonioNeural',
  lang: 'pt-BR',
  outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
  pitch: '-10%', // Tom mais grave de narrador
  rate: '-5%'    // Ritmo mais pausado
  });

  const arquivoSaida = path.join(__dirname, 'narracao.mp3');

  console.log('Gerando voz do Mestre...');
  await tts.ttsPromise(textoLimpo, arquivoSaida);

  console.log('Narrando...');
  await sound.play(arquivoSaida); // Toca o áudio e espera terminar
  console.log('Cena concluída!');
}

module.exports = {
  applyCors,
  getRoomFromReq,
  parseJsonBody,
  sendJson,
  narrarMensagem
};
