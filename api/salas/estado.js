import { query } from "../_lib/db.js";
import { requireAuth } from "../_lib/auth.js";
import { REGRAS_CRIACAO } from "../_lib/dados.js";
import { normalizarCodigoConvite } from "../_lib/juiz.js";
import { applyCors, assertMethod, getQueryParams, handleError, HttpError, sendJson } from "../_lib/http.js";

const TELAS_VALIDAS_PRESENCA = new Set(["SALA_CRIACAO", "CRIACAO_PERSONAGEM", "ESPERA_MUNDO", "JOGO"]);

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    assertMethod(req, "GET");
    const usuario = await requireAuth(req);
    const params = getQueryParams(req);

    const salaId = typeof params.salaId === "string" ? params.salaId.trim() : "";
    const codigo = normalizarCodigoConvite(params.codigo || "");
    const tela = typeof params.tela === "string" ? params.tela.trim() : "";
    if (!salaId && !codigo) throw new HttpError(400, "Informe o código ou ID da sala.");

    const salaRes = salaId
      ? await query("SELECT id, codigo_convite, nome_mundo, fase_atual, estado_jogo, criado_em, atualizado_em FROM salas WHERE id = $1", [salaId])
      : await query("SELECT id, codigo_convite, nome_mundo, fase_atual, estado_jogo, criado_em, atualizado_em FROM salas WHERE codigo_convite = $1", [codigo]);

    if (salaRes.rows.length === 0) throw new HttpError(404, "Sala não encontrada.");
    const sala = salaRes.rows[0];

    const jogadoresRes = await query(
      `SELECT id, sala_id, usuario_id, slot, eh_lider, nome_usuario, ficha_personagem, vivo, acao_pendente, pronto
       FROM jogadores WHERE sala_id = $1 ORDER BY slot ASC`,
      [sala.id]
    );

    const meuJogador = jogadoresRes.rows.find((j) => j.usuario_id === usuario.id);
    if (!meuJogador) throw new HttpError(403, "Você não faz parte desta sala.");

    let estadoJogo = sala.estado_jogo || {};
    const agora = Date.now();

    if (TELAS_VALIDAS_PRESENCA.has(tela)) {
      const upd = await query(
        `UPDATE salas
         SET estado_jogo = jsonb_set(
           CASE WHEN jsonb_typeof(estado_jogo->'presenca') = 'object' THEN estado_jogo
                ELSE jsonb_set(estado_jogo, '{presenca}', '{}'::jsonb, true) END,
           ARRAY['presenca', $1::text],
           $2::jsonb,
           true
         )
         WHERE id = $3
         RETURNING estado_jogo`,
        [usuario.id, JSON.stringify({ tela, ultimoVisto: agora }), sala.id]
      );
      if (upd.rows.length > 0) estadoJogo = upd.rows[0].estado_jogo;
    }

    const presencaMap = estadoJogo?.presenca || {};
    const jogadores = jogadoresRes.rows.map((j) => {
      const reg = presencaMap[j.usuario_id];
      const online = Boolean(reg && typeof reg.ultimoVisto === "number" && agora - reg.ultimoVisto <= REGRAS_CRIACAO.PRESENCA_TIMEOUT_MS);
      return {
        id: j.id,
        usuario_id: j.usuario_id,
        slot: j.slot,
        eh_lider: j.eh_lider,
        nome_usuario: j.nome_usuario,
        ficha_personagem: j.ficha_personagem,
        personagemCriado: Boolean(j.ficha_personagem),
        vivo: j.vivo,
        pronto: j.pronto,
        acao_pendente: j.usuario_id === usuario.id ? j.acao_pendente : null,
        ehVoce: j.usuario_id === usuario.id,
        online,
        telaAtual: online ? reg.tela : null
      };
    });

    const histRes = await query(
      `SELECT id, autor, tipo, conteudo, criado_em
       FROM historico_mensagens
       WHERE sala_id = $1
       ORDER BY id ASC
       LIMIT 200`,
      [sala.id]
    );

    const todosPersonagensCriados = jogadores.length > 0 && jogadores.every((j) => j.personagemCriado);

    return sendJson(res, 200, {
      servidorAgora: agora,
      sala: { ...sala, estado_jogo: estadoJogo },
      jogadores,
      historico: histRes.rows,
      resumo: {
        meuJogadorId: meuJogador.id,
        meuUsuarioId: usuario.id,
        souLider: Boolean(meuJogador.eh_lider),
        meuPersonagemCriado: Boolean(meuJogador.ficha_personagem),
        totalJogadores: jogadores.length,
        maxJogadores: REGRAS_CRIACAO.MAX_JOGADORES_SALA,
        personagensCriados: jogadores.filter((j) => j.personagemCriado).length,
        todosPersonagensCriados,
        podeCriarMundo: sala.fase_atual === "CRIACAO" && Boolean(meuJogador.eh_lider) && todosPersonagensCriados,
        onlineCount: jogadores.filter((j) => j.online).length
      }
    });
  } catch (err) {
    return handleError(res, err);
  }
}
