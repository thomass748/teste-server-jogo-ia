import { withTransaction } from "../_lib/db.js";
import { requireAuth } from "../_lib/auth.js";
import { criarFichaPersonagem } from "../_lib/juiz.js";
import { applyCors, assertMethod, handleError, HttpError, readJsonBody, sendJson } from "../_lib/http.js";

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    assertMethod(req, "POST");
    const usuario = await requireAuth(req);
    const body = await readJsonBody(req);
    const salaId = typeof body.salaId === "string" ? body.salaId.trim() : "";
    if (!salaId) throw new HttpError(400, "Identificador da sala não informado.");

    const ficha = criarFichaPersonagem({
      nome: body.nome,
      raca: body.raca,
      classe: body.classe,
      atributosBase: body.atributosBase,
      humanoBonus1: body.humanoBonus1,
      humanoBonus2: body.humanoBonus2,
      humanoProficiencia: body.humanoProficiencia
    });

    const jogadorAtualizado = await withTransaction(async (client) => {
      const salaRes = await client.query("SELECT id, fase_atual FROM salas WHERE id = $1 FOR UPDATE", [salaId]);
      if (salaRes.rows.length === 0) throw new HttpError(404, "Sala não encontrada.");
      if (salaRes.rows[0].fase_atual !== "CRIACAO") {
        throw new HttpError(409, "Este mundo já foi criado.");
      }

      const jogRes = await client.query(
        "SELECT id, ficha_personagem FROM jogadores WHERE sala_id = $1 AND usuario_id = $2",
        [salaId, usuario.id]
      );
      if (jogRes.rows.length === 0) throw new HttpError(403, "Você não faz parte desta sala.");
      if (jogRes.rows[0].ficha_personagem) {
        throw new HttpError(409, "Você já criou o seu personagem nesta sala.");
      }

      const upd = await client.query(
        `UPDATE jogadores SET ficha_personagem = $1::jsonb, pronto = TRUE
         WHERE id = $2
         RETURNING id, sala_id, usuario_id, slot, eh_lider, nome_usuario, ficha_personagem, vivo, pronto`,
        [JSON.stringify(ficha), jogRes.rows[0].id]
      );
      await client.query("UPDATE salas SET atualizado_em = NOW() WHERE id = $1", [salaId]);
      return upd.rows[0];
    });

    return sendJson(res, 200, { mensagem: "Personagem criado e salvo!", jogador: jogadorAtualizado, ficha });
  } catch (err) {
    return handleError(res, err);
  }
}
