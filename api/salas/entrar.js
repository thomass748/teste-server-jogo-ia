import { withTransaction } from "../_lib/db.js";
import { requireAuth } from "../_lib/auth.js";
import { REGRAS_CRIACAO } from "../_lib/dados.js";
import { normalizarCodigoConvite } from "../_lib/juiz.js";
import { applyCors, assertMethod, handleError, HttpError, readJsonBody, sendJson } from "../_lib/http.js";

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    assertMethod(req, "POST");
    const usuario = await requireAuth(req);
    const body = await readJsonBody(req);

    const codigo = normalizarCodigoConvite(body.codigo_convite);
    if (codigo.length < 3 || codigo.length > 10) {
      throw new HttpError(400, "Informe um código de convite válido (ex.: ORC-99).");
    }

    const resultado = await withTransaction(async (client) => {
      const salaRes = await client.query(
        `SELECT id, codigo_convite, nome_mundo, fase_atual, estado_jogo, criado_em, atualizado_em
         FROM salas WHERE codigo_convite = $1 FOR UPDATE`,
        [codigo]
      );
      if (salaRes.rows.length === 0) throw new HttpError(404, "Nenhuma sala encontrada com este código.");

      const sala = salaRes.rows[0];
      const jogadoresRes = await client.query(
        `SELECT id, sala_id, usuario_id, slot, eh_lider, nome_usuario, ficha_personagem, vivo, pronto
         FROM jogadores WHERE sala_id = $1 ORDER BY slot ASC`,
        [sala.id]
      );

      const existente = jogadoresRes.rows.find((j) => j.usuario_id === usuario.id);
      if (existente) return { reconectado: true, sala, jogador: existente };

      if (sala.fase_atual !== "CRIACAO") {
        throw new HttpError(403, "Este mundo já foi iniciado. Apenas jogadores do grupo podem entrar.");
      }
      if (jogadoresRes.rows.length >= REGRAS_CRIACAO.MAX_JOGADORES_SALA) {
        throw new HttpError(409, "Esta sala já está lotada (máximo 3 jogadores).");
      }

      const usados = new Set(jogadoresRes.rows.map((j) => j.slot));
      const proximoSlot = [1, 2, 3].find((s) => !usados.has(s));

      const novo = await client.query(
        `INSERT INTO jogadores (sala_id, usuario_id, slot, eh_lider, nome_usuario, ficha_personagem, vivo, acao_pendente, pronto)
         VALUES ($1, $2, $3, FALSE, $4, NULL, TRUE, NULL, FALSE)
         RETURNING id, sala_id, usuario_id, slot, eh_lider, nome_usuario, ficha_personagem, vivo, pronto`,
        [sala.id, usuario.id, proximoSlot, usuario.nome_usuario]
      );
      await client.query("UPDATE salas SET atualizado_em = NOW() WHERE id = $1", [sala.id]);

      return { reconectado: false, sala, jogador: novo.rows[0] };
    });

    return sendJson(res, resultado.reconectado ? 200 : 201, resultado);
  } catch (err) {
    return handleError(res, err);
  }
}
