import { requireAuth } from "../_lib/auth.js";
import { applyCors, assertMethod, handleError, sendJson } from "../_lib/http.js";

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    assertMethod(req, "GET");
    const usuario = await requireAuth(req);
    return sendJson(res, 200, { usuario });
  } catch (err) {
    return handleError(res, err);
  }
}
