import { query } from "../_lib/db.js";
import { requireAuth } from "../_lib/auth.js";
import { REGRAS_CRIACAO } from "../_lib/dados.js";
import { applyCors, assertMethod, handleError, sendJson } from "../_lib/http.js";

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    assertMethod(req, "GET");
    const usuario = await requireAuth(req);

    const { rows: salasRows } = await query(
      `SELECT s.id, s.codigo_convite, s.nome_mundo, s.fase_atual, s.estado_jogo, s.criado_em, s.atualizado_em,
              j.id AS meu_jogador_id, j.slot AS meu_slot, j.eh_lider, j.ficha_personagem AS minha_ficha
       FROM salas s
       INNER JOIN jogadores j ON j.sala_id = s.id
       WHERE j.usuario_id = $1
       ORDER BY s.atualizado_em DESC, s.criado_em DESC`,
      [usuario.id]
    );

    if (salasRows.length === 0) return sendJson(res, 200, { mundosSalvos: [], salasEmCriacao: [] });

    const salaIds = salasRows.map((r) => r.id);
    const { rows: jogadoresRows } = await query(
      `SELECT id, sala_id, usuario_id, slot, eh_lider, nome_usuario, ficha_personagem, vivo, pronto
       FROM jogadores WHERE sala_id = ANY($1::uuid[]) ORDER BY slot ASC`,
      [salaIds]
    );

    const jogadoresPorSala = new Map();
    for (const j of jogadoresRows) {
      if (!jogadoresPorSala.has(j.sala_id)) jogadoresPorSala.set(j.sala_id, []);
      jogadoresPorSala.get(j.sala_id).push(j);
    }

    const agora = Date.now();
    const mundosSalvos = [];
    const salasEmCriacao = [];

    for (const row of salasRows) {
      const presencaMap = row.estado_jogo?.presenca || {};
      const membros = (jogadoresPorSala.get(row.id) || []).map((m) => {
        const reg = presencaMap[m.usuario_id];
        const online = Boolean(reg && typeof reg.ultimoVisto === "number" && agora - reg.ultimoVisto <= REGRAS_CRIACAO.PRESENCA_TIMEOUT_MS);
        return {
          id: m.id,
          usuario_id: m.usuario_id,
          slot: m.slot,
          eh_lider: m.eh_lider,
          nome_usuario: m.nome_usuario,
          nome_personagem: m.ficha_personagem?.identidade?.nome || null,
          raca: m.ficha_personagem?.identidade?.raca || null,
          classe: m.ficha_personagem?.identidade?.classe || null,
          nivel: m.ficha_personagem?.nivel || 1,
          vivo: m.vivo,
          personagemCriado: Boolean(m.ficha_personagem),
          online
        };
      });

      const item = {
        id: row.id,
        codigo_convite: row.codigo_convite,
        nome_mundo: row.nome_mundo,
        fase_atual: row.fase_atual,
        tema: row.estado_jogo?.mundo?.tema || "Fantasia Medieval",
        localAtual: row.estado_jogo?.mundo?.localAtual || "",
        turnosJogados: row.estado_jogo?.estatisticasSessao?.turnosJogados || 0,
        criado_em: row.criado_em,
        atualizado_em: row.atualizado_em,
        eh_lider: row.eh_lider,
        meu_personagem: row.minha_ficha
          ? {
              nome: row.minha_ficha.identidade?.nome,
              raca: row.minha_ficha.identidade?.raca,
              classe: row.minha_ficha.identidade?.classe,
              nivel: row.minha_ficha.nivel || 1
            }
          : null,
        total_jogadores: membros.length,
        total_prontos: membros.filter((m) => m.personagemCriado).length,
        online_agora: membros.filter((m) => m.online).length,
        jogadores: membros
      };

      if (row.fase_atual === "CRIACAO") salasEmCriacao.push(item);
      else mundosSalvos.push(item);
    }

    return sendJson(res, 200, { mundosSalvos, salasEmCriacao });
  } catch (err) {
    return handleError(res, err);
  }
}
