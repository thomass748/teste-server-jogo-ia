import { withTransaction } from "../_lib/db.js";
import { requireAuth } from "../_lib/auth.js";
import { applyCors, assertMethod, handleError, HttpError, readJsonBody, sendJson } from "../_lib/http.js";

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    assertMethod(req, "POST");
    const usuario = await requireAuth(req);
    const body = await readJsonBody(req);
    const salaId = typeof body.salaId === "string" ? body.salaId.trim() : "";
    if (!salaId) throw new HttpError(400, "Identificador da sala não informado.");

    const agora = Date.now();
    const sala = await withTransaction(async (client) => {
      const salaRes = await client.query("SELECT id, fase_atual FROM salas WHERE id = $1 FOR UPDATE", [salaId]);
      if (salaRes.rows.length === 0) throw new HttpError(404, "Mundo não encontrado.");
      if (salaRes.rows[0].fase_atual === "CRIACAO") {
        throw new HttpError(400, "Este mundo ainda está em fase de criação.");
      }

      const jogRes = await client.query("SELECT id FROM jogadores WHERE sala_id = $1 AND usuario_id = $2", [salaId, usuario.id]);
      if (jogRes.rows.length === 0) throw new HttpError(403, "Você não faz parte deste mundo.");

      const upd = await client.query(
        `UPDATE salas
         SET estado_jogo = jsonb_set(
               jsonb_set(estado_jogo, '{ultimaAberturaSessao}', to_jsonb($1::bigint), true),
               '{ultimoInicioPor}', to_jsonb($2::text), true
             ),
             atualizado_em = NOW()
         WHERE id = $3
         RETURNING id, codigo_convite, nome_mundo, fase_atual, estado_jogo`,
        [agora, usuario.nome_usuario, salaId]
      );
      return upd.rows[0];
    });

    return sendJson(res, 200, { ultimaAberturaSessao: agora, ultimoInicioPor: usuario.nome_usuario, sala });
  } catch (err) {
    return handleError(res, err);
  }
}
