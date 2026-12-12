import { withTransaction } from "../_lib/db.js";
import { requireAuth } from "../_lib/auth.js";
import { criarEstadoJogoInicial, gerarCodigoConvite } from "../_lib/juiz.js";
import { applyCors, assertMethod, handleError, HttpError, readJsonBody, sendJson } from "../_lib/http.js";

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    assertMethod(req, "POST");
    const usuario = await requireAuth(req);
    const body = await readJsonBody(req);

    const nomeMundo = typeof body.nome_mundo === "string" ? body.nome_mundo.trim() : "";
    if (nomeMundo.length < 2 || nomeMundo.length > 100) {
      throw new HttpError(400, "O nome do mundo deve ter entre 2 e 100 caracteres.");
    }

    const estadoInicial = criarEstadoJogoInicial();
    const resultado = await withTransaction(async (client) => {
      let sala = null;
      for (let t = 0; t < 10; t++) {
        const codigo = gerarCodigoConvite();
        const check = await client.query("SELECT id FROM salas WHERE codigo_convite = $1", [codigo]);
        if (check.rows.length > 0) continue;

        const inserted = await client.query(
          `INSERT INTO salas (codigo_convite, nome_mundo, fase_atual, estado_jogo)
           VALUES ($1, $2, 'CRIACAO', $3::jsonb)
           RETURNING id, codigo_convite, nome_mundo, fase_atual, estado_jogo, criado_em, atualizado_em`,
          [codigo, nomeMundo, JSON.stringify(estadoInicial)]
        );
        sala = inserted.rows[0];
        break;
      }

      if (!sala) throw new HttpError(500, "Não foi possível gerar um código de convite único.");

      const jog = await client.query(
        `INSERT INTO jogadores (sala_id, usuario_id, slot, eh_lider, nome_usuario, ficha_personagem, vivo, acao_pendente, pronto)
         VALUES ($1, $2, 1, TRUE, $3, NULL, TRUE, NULL, FALSE)
         RETURNING id, sala_id, usuario_id, slot, eh_lider, nome_usuario, ficha_personagem, vivo, pronto`,
        [sala.id, usuario.id, usuario.nome_usuario]
      );

      return { sala, jogador: jog.rows[0] };
    });

    return sendJson(res, 201, resultado);
  } catch (err) {
    return handleError(res, err);
  }
}
