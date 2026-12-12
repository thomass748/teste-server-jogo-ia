import { query } from "../_lib/db.js";
import { gerarToken, verificarSenha } from "../_lib/auth.js";
import { applyCors, assertMethod, handleError, HttpError, readJsonBody, sendJson } from "../_lib/http.js";

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    assertMethod(req, "POST");
    const body = await readJsonBody(req);
    const nomeUsuario = typeof body.nome_usuario === "string" ? body.nome_usuario.trim() : "";
    const senha = typeof body.senha === "string" ? body.senha : "";

    if (!nomeUsuario || !senha) throw new HttpError(400, "Informe nome de usuário e senha.");

    const { rows } = await query(
      "SELECT id, nome_usuario, senha_hash FROM usuarios WHERE LOWER(nome_usuario) = LOWER($1)",
      [nomeUsuario]
    );
    if (rows.length === 0 || !verificarSenha(senha, rows[0].senha_hash)) {
      throw new HttpError(401, "Nome de usuário ou senha inválidos.");
    }

    const usuario = { id: rows[0].id, nome_usuario: rows[0].nome_usuario };
    return sendJson(res, 200, { token: gerarToken(usuario), usuario });
  } catch (err) {
    return handleError(res, err);
  }
}
