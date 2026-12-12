import { query } from "../_lib/db.js";
import { gerarToken, hashSenha, validarCredenciaisEntrada } from "../_lib/auth.js";
import { applyCors, assertMethod, handleError, HttpError, readJsonBody, sendJson } from "../_lib/http.js";

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    assertMethod(req, "POST");
    const body = await readJsonBody(req);
    const { nomeUsuario, senha } = validarCredenciaisEntrada(body.nome_usuario, body.senha);

    const existente = await query("SELECT id FROM usuarios WHERE LOWER(nome_usuario) = LOWER($1)", [nomeUsuario]);
    if (existente.rows.length > 0) {
      throw new HttpError(409, "Este nome de usuário já está em uso. Escolha outro.");
    }

    const senhaHash = hashSenha(senha);
    const { rows } = await query(
      "INSERT INTO usuarios (nome_usuario, senha_hash) VALUES ($1, $2) RETURNING id, nome_usuario",
      [nomeUsuario, senhaHash]
    );
    const usuario = rows[0];
    return sendJson(res, 201, { token: gerarToken(usuario), usuario });
  } catch (err) {
    return handleError(res, err);
  }
}
