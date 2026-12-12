import { query } from "../_lib/db.js";
import { requireAuth } from "../_lib/auth.js";
import { applyCors, assertMethod, handleError, readJsonBody, sendJson } from "../_lib/http.js";

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    assertMethod(req, "POST");
    const usuario = await requireAuth(req);
    const body = await readJsonBody(req);
    const salaId = typeof body.salaId === "string" ? body.salaId.trim() : "";
    if (salaId) {
      await query("UPDATE salas SET estado_jogo = estado_jogo #- ARRAY['presenca', $1::text] WHERE id = $2", [usuario.id, salaId]);
    }
    return sendJson(res, 200, { ok: true });
  } catch (err) {
    return handleError(res, err);
  }
}
