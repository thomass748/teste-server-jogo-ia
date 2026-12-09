const { DADOS_INICIAIS, MENSAGEM_INICIAL } = require("../lib/rpg");
const { applyCors, sendJson } = require("../lib/http");

module.exports = async function handler(req, res) {
  if (applyCors(req, res)) return;

  if (req.method !== "GET") {
    return sendJson(res, 405, { erro: "Method not allowed" });
  }

  return sendJson(res, 200, {
    mensagemInicial: MENSAGEM_INICIAL,
    mundo: DADOS_INICIAIS.mundo,
    personagem: {
      nome: DADOS_INICIAIS.personagem.identidade.nome,
      raca: DADOS_INICIAIS.personagem.identidade.raca,
      classe: DADOS_INICIAIS.personagem.identidade.classe,
      nivel: DADOS_INICIAIS.personagem.identidade.nivel,
      hpAtual: DADOS_INICIAIS.personagem.combate.hpAtual,
      hpMaximo: DADOS_INICIAIS.personagem.identidade.hpMaximo,
      dinheiro: DADOS_INICIAIS.personagem.identidade.dinheiro,
    },
  });
};
