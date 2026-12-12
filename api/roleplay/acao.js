import { query, withTransaction } from "../_lib/db.js";
import { requireAuth } from "../_lib/auth.js";
import { REGRAS_CRIACAO } from "../_lib/dados.js";
import { gerarRespostaMestre } from "../_lib/mestre.js";
import { applyCors, assertMethod, handleError, HttpError, readJsonBody, sendJson } from "../_lib/http.js";

const MAX_ACAO_LENGTH = 2000;

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    assertMethod(req, "POST");
    const usuario = await requireAuth(req);
    const body = await readJsonBody(req);
    const salaId = typeof body.salaId === "string" ? body.salaId.trim() : "";
    const acaoTipo = typeof body.acaoTipo === "string" ? body.acaoTipo.trim() : "confirmar";
    const acaoTexto = typeof body.acao === "string" ? body.acao.trim() : "";

    if (!salaId) throw new HttpError(400, "Identificador da sala não informado.");

    const agora = Date.now();

    if (acaoTipo === "cancelar") {
      await withTransaction(async (client) => {
        const salaRes = await client.query(
          "SELECT id, fase_atual, estado_jogo FROM salas WHERE id = $1 FOR UPDATE",
          [salaId]
        );
        if (salaRes.rows.length === 0) throw new HttpError(404, "Sala não encontrada.");
        const sala = salaRes.rows[0];
        if (sala.estado_jogo?.enviando) {
          throw new HttpError(409, "O Mestre já está narrando a resposta.");
        }

        const jogRes = await client.query(
          "SELECT id FROM jogadores WHERE sala_id = $1 AND usuario_id = $2",
          [salaId, usuario.id]
        );
        if (jogRes.rows.length === 0) throw new HttpError(403, "Você não faz parte desta sala.");

        await client.query(
          "UPDATE jogadores SET pronto = FALSE, acao_pendente = NULL WHERE id = $1",
          [jogRes.rows[0].id]
        );
      });

      return sendJson(res, 200, { status: "cancelado" });
    }

    if (acaoTipo !== "forcar") {
      if (!acaoTexto) throw new HttpError(400, "Escreva a ação do seu personagem antes de confirmar.");
      if (acaoTexto.length > MAX_ACAO_LENGTH) {
        throw new HttpError(413, `A ação pode ter no máximo ${MAX_ACAO_LENGTH} caracteres.`);
      }
    } else if (acaoTexto.length > MAX_ACAO_LENGTH) {
      throw new HttpError(413, `A ação pode ter no máximo ${MAX_ACAO_LENGTH} caracteres.`);
    }

    const prep = await withTransaction(async (client) => {
      const salaRes = await client.query(
        "SELECT id, nome_mundo, fase_atual, estado_jogo FROM salas WHERE id = $1 FOR UPDATE",
        [salaId]
      );
      if (salaRes.rows.length === 0) throw new HttpError(404, "Sala não encontrada.");
      const sala = salaRes.rows[0];
      if (sala.fase_atual === "CRIACAO") {
        throw new HttpError(400, "O mundo ainda está em fase de criação.");
      }
      if (sala.estado_jogo?.enviando) {
        return { jaEnviando: true, sala };
      }

      const jogRes = await client.query(
        `SELECT id, usuario_id, slot, eh_lider, nome_usuario, ficha_personagem, vivo, acao_pendente, pronto
         FROM jogadores WHERE sala_id = $1 ORDER BY slot ASC`,
        [salaId]
      );
      const jogadores = jogRes.rows;
      const eu = jogadores.find((j) => j.usuario_id === usuario.id);
      if (!eu) throw new HttpError(403, "Você não faz parte desta sala.");
      if (eu.vivo === false) throw new HttpError(403, "Seu personagem está incapacitado.");

      if (acaoTipo === "forcar") {
        if (!eu.eh_lider) {
          throw new HttpError(403, "Apenas o líder do grupo pode forçar o envio.");
        }
        if (acaoTexto && !eu.pronto) {
          await client.query(
            "UPDATE jogadores SET acao_pendente = $1, pronto = TRUE WHERE id = $2",
            [acaoTexto, eu.id]
          );
          eu.acao_pendente = acaoTexto;
          eu.pronto = true;
        }
      } else {
        await client.query(
          "UPDATE jogadores SET acao_pendente = $1, pronto = TRUE WHERE id = $2",
          [acaoTexto, eu.id]
        );
        eu.acao_pendente = acaoTexto;
        eu.pronto = true;
      }

      const presencaMap = sala.estado_jogo?.presenca || {};
      const ativosOnline = jogadores.filter((j) => {
        if (j.vivo === false) return false;
        if (j.usuario_id === usuario.id) return true;
        const reg = presencaMap[j.usuario_id];
        return Boolean(reg && typeof reg.ultimoVisto === "number" && agora - reg.ultimoVisto <= REGRAS_CRIACAO.PRESENCA_TIMEOUT_MS);
      });

      const prontos = jogadores.filter((j) => j.vivo !== false && j.pronto && j.acao_pendente);
      const todosOnlineProntos = ativosOnline.length > 0 && ativosOnline.every((j) => j.pronto && j.acao_pendente);
      const deveEnviar = todosOnlineProntos || (acaoTipo === "forcar" && prontos.length > 0);

      if (!deveEnviar) {
        if (acaoTipo === "forcar") {
          throw new HttpError(400, "Nenhum jogador confirmou uma ação ainda.");
        }
        return {
          aguardando: true,
          prontosCount: prontos.length,
          totalNecessario: ativosOnline.length
        };
      }

      // Marca como enviando para todos os jogadores verem no polling
      await client.query(
        `UPDATE salas
         SET estado_jogo = jsonb_set(
               jsonb_set(estado_jogo, '{enviando}', 'true'::jsonb, true),
               '{ultimoErro}', '""'::jsonb, true
             ),
             atualizado_em = NOW()
         WHERE id = $1`,
        [salaId]
      );

      return {
        enviarAgora: true,
        sala,
        jogadores,
        acoesJogadores: prontos.map((j) => ({
          jogadorId: j.id,
          nome: j.ficha_personagem?.identidade?.nome || j.nome_usuario,
          acao: j.acao_pendente
        }))
      };
    });

    if (prep.jaEnviando) {
      return sendJson(res, 200, { status: "enviando" });
    }
    if (prep.aguardando) {
      return sendJson(res, 200, {
        status: "aguardando",
        prontosCount: prep.prontosCount,
        totalNecessario: prep.totalNecessario
      });
    }

    // Chama o Mestre IA fora da transação
    try {
      const histRes = await query(
        `SELECT autor, tipo, conteudo
         FROM historico_mensagens
         WHERE sala_id = $1
         ORDER BY id ASC
         LIMIT 60`,
        [salaId]
      );

      const respostaMestre = await gerarRespostaMestre({
        nomeMundo: prep.sala.nome_mundo,
        tema: prep.sala.estado_jogo?.mundo?.tema || "Fantasia Medieval",
        jogadores: prep.jogadores,
        historico: histRes.rows,
        acoesJogadores: prep.acoesJogadores
      });

      const turnosAtual = Number(prep.sala.estado_jogo?.estatisticasSessao?.turnosJogados || 0) + 1;

      await withTransaction(async (client) => {
        for (const a of prep.acoesJogadores) {
          await client.query(
            "INSERT INTO historico_mensagens (sala_id, autor, tipo, conteudo) VALUES ($1, $2, 'acao', $3)",
            [salaId, a.nome, a.acao]
          );
        }

        await client.query(
          "INSERT INTO historico_mensagens (sala_id, autor, tipo, conteudo) VALUES ($1, 'mestre', 'narrativa', $2)",
          [salaId, respostaMestre]
        );

        await client.query(
          `UPDATE salas
           SET estado_jogo = jsonb_set(
                 jsonb_set(
                   jsonb_set(
                     jsonb_set(estado_jogo, '{enviando}', 'false'::jsonb, true),
                     '{ultimoErro}', '""'::jsonb, true
                   ),
                   '{estatisticasSessao,turnosJogados}', to_jsonb($1::int), true
                 ),
                 '{rascunhoCompartilhado}', '""'::jsonb, true
               ),
               atualizado_em = NOW()
           WHERE id = $2`,
          [turnosAtual, salaId]
        );

        await client.query(
          "UPDATE jogadores SET pronto = FALSE, acao_pendente = NULL WHERE sala_id = $1",
          [salaId]
        );
      });

      return sendJson(res, 200, { status: "enviado", resposta: respostaMestre });
    } catch (aiErr) {
      console.error("[Roleplay] Erro ao consultar Mestre IA:", aiErr);
      const erroMsg = aiErr.message || "Falha ao conversar com o Mestre.";
      await withTransaction(async (client) => {
        await client.query(
          `UPDATE salas
           SET estado_jogo = jsonb_set(
                 jsonb_set(estado_jogo, '{enviando}', 'false'::jsonb, true),
                 '{ultimoErro}', to_jsonb($1::text), true
               ),
               atualizado_em = NOW()
           WHERE id = $2`,
          [erroMsg, salaId]
        );
        await client.query(
          "UPDATE jogadores SET pronto = FALSE WHERE sala_id = $1",
          [salaId]
        );
      }).catch(() => {});

      return sendJson(res, 502, { erro: erroMsg });
    }
  } catch (err) {
    return handleError(res, err);
  }
}
