import { query, withTransaction } from "../_lib/db.js";
import { requireAuth } from "../_lib/auth.js";
import { gerarAberturaPersonalizada } from "../_lib/mestre.js";
import { applyCors, assertMethod, handleError, HttpError, readJsonBody, sendJson } from "../_lib/http.js";

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    assertMethod(req, "POST");
    const usuario = await requireAuth(req);
    const body = await readJsonBody(req);
    const salaId = typeof body.salaId === "string" ? body.salaId.trim() : "";
    if (!salaId) throw new HttpError(400, "Identificador da sala não informado.");

    // Pré-validação antes de chamar a IA (evita travar transação no banco)
    const salaPreRes = await query(
      "SELECT id, nome_mundo, fase_atual, estado_jogo FROM salas WHERE id = $1",
      [salaId]
    );
    if (salaPreRes.rows.length === 0) throw new HttpError(404, "Sala não encontrada.");
    const salaPre = salaPreRes.rows[0];
    if (salaPre.fase_atual !== "CRIACAO") throw new HttpError(409, "Este mundo já foi criado.");

    const jogPreRes = await query(
      "SELECT id, usuario_id, eh_lider, nome_usuario, ficha_personagem FROM jogadores WHERE sala_id = $1 ORDER BY slot ASC",
      [salaPre.id]
    );
    const jogadoresPre = jogPreRes.rows;
    const euPre = jogadoresPre.find((j) => j.usuario_id === usuario.id);
    if (!euPre) throw new HttpError(403, "Você não faz parte desta sala.");
    if (!euPre.eh_lider) throw new HttpError(403, "Apenas o líder do grupo pode criar o mundo.");

    const pendentesPre = jogadoresPre.filter((j) => !j.ficha_personagem);
    if (pendentesPre.length > 0) {
      throw new HttpError(
        400,
        `Todos precisam criar seus personagens antes. Faltam: ${pendentesPre.map((p) => p.nome_usuario).join(", ")}.`
      );
    }

    // Gera abertura personalizada com o Mestre IA
    const aberturaIA = await gerarAberturaPersonalizada({
      nomeMundo: salaPre.nome_mundo,
      tema: salaPre.estado_jogo?.mundo?.tema || "Fantasia Medieval",
      jogadores: jogadoresPre
    });

    const agora = Date.now();
    const salaAtualizada = await withTransaction(async (client) => {
      const salaRes = await client.query(
        "SELECT id, codigo_convite, nome_mundo, fase_atual, estado_jogo FROM salas WHERE id = $1 FOR UPDATE",
        [salaId]
      );
      if (salaRes.rows.length === 0) throw new HttpError(404, "Sala não encontrada.");
      const sala = salaRes.rows[0];
      if (sala.fase_atual !== "CRIACAO") throw new HttpError(409, "Este mundo já foi criado.");

      const jogadoresRes = await client.query(
        "SELECT id, usuario_id, eh_lider, nome_usuario, ficha_personagem FROM jogadores WHERE sala_id = $1 ORDER BY slot ASC",
        [sala.id]
      );
      const jogadores = jogadoresRes.rows;

      const upd = await client.query(
        `UPDATE salas
         SET fase_atual = 'ROLEPLAY',
             estado_jogo = jsonb_set(
               jsonb_set(estado_jogo, '{ultimaAberturaSessao}', to_jsonb($1::bigint), true),
               '{ultimoInicioPor}', to_jsonb($2::text), true
             ),
             atualizado_em = NOW()
         WHERE id = $3
         RETURNING id, codigo_convite, nome_mundo, fase_atual, estado_jogo, criado_em, atualizado_em`,
        [agora, usuario.nome_usuario, sala.id]
      );

      await client.query("UPDATE jogadores SET pronto = FALSE, acao_pendente = NULL WHERE sala_id = $1", [sala.id]);

      const resumoGrupo = jogadores
        .map((j) => `${j.ficha_personagem.identidade.nome} (${j.ficha_personagem.identidade.raca} ${j.ficha_personagem.identidade.classe})`)
        .join(", ");

      await client.query(
        "INSERT INTO historico_mensagens (sala_id, autor, tipo, conteudo) VALUES ($1, 'sistema', 'sistema', $2)",
        [sala.id, `Mundo "${sala.nome_mundo}" criado e salvo! Grupo: ${resumoGrupo}.`]
      );

      await client.query(
        "INSERT INTO historico_mensagens (sala_id, autor, tipo, conteudo) VALUES ($1, 'mestre', 'narrativa', $2)",
        [sala.id, aberturaIA]
      );

      return upd.rows[0];
    });

    return sendJson(res, 200, {
      mensagem: "Mundo criado e aventura iniciada pelo Mestre!",
      sala: salaAtualizada
    });
  } catch (err) {
    return handleError(res, err);
  }
}
