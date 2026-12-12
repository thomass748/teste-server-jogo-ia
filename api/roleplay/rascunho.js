import { withTransaction } from "../_lib/db.js";
import { requireAuth } from "../_lib/auth.js";
import { applyCors, assertMethod, handleError, HttpError, readJsonBody, sendJson } from "../_lib/http.js";

const MAX_RASCUNHO_LENGTH = 2000;

function obterEdicao(base, texto) {
  let inicio = 0;
  while (inicio < base.length && inicio < texto.length && base[inicio] === texto[inicio]) inicio++;

  let fimBase = base.length;
  let fimTexto = texto.length;
  while (fimBase > inicio && fimTexto > inicio && base[fimBase - 1] === texto[fimTexto - 1]) {
    fimBase--;
    fimTexto--;
  }

  return { inicio, fim: fimBase, inserido: texto.slice(inicio, fimTexto) };
}

function mesclarRascunhos(base, textoNovo, textoAtual) {
  if (textoNovo === base) return textoAtual;
  if (textoAtual === base || textoAtual === textoNovo) return textoNovo;

  const edicaoNova = obterEdicao(base, textoNovo);
  const edicaoAtual = obterEdicao(base, textoAtual);

  if (edicaoNova.inicio === edicaoAtual.inicio &&
      edicaoNova.fim === edicaoAtual.fim &&
      edicaoNova.inserido && edicaoAtual.inserido) {
    const combinado = `${edicaoAtual.inserido}${edicaoNova.inserido}`;
    return `${base.slice(0, edicaoNova.inicio)}${combinado}${base.slice(edicaoNova.fim)}`;
  }

  const edicoesIndependentes =
    edicaoNova.fim <= edicaoAtual.inicio || edicaoAtual.fim <= edicaoNova.inicio;
  if (!edicoesIndependentes) return textoNovo;

  return [edicaoNova, edicaoAtual]
    .sort((a, b) => b.inicio - a.inicio)
    .reduce(
      (texto, edicao) => texto.slice(0, edicao.inicio) + edicao.inserido + texto.slice(edicao.fim),
      base
    );
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    assertMethod(req, "POST");
    const usuario = await requireAuth(req);
    const body = await readJsonBody(req);
    const salaId = typeof body.salaId === "string" ? body.salaId.trim() : "";
    const base = typeof body.base === "string" ? body.base : "";
    const texto = typeof body.texto === "string" ? body.texto : "";

    if (!salaId) throw new HttpError(400, "Identificador da sala não informado.");
    if (texto.length > MAX_RASCUNHO_LENGTH || base.length > MAX_RASCUNHO_LENGTH) {
      throw new HttpError(413, `O rascunho pode ter no máximo ${MAX_RASCUNHO_LENGTH} caracteres.`);
    }

    const rascunho = await withTransaction(async (client) => {
      const salaRes = await client.query(
        "SELECT id, fase_atual, estado_jogo FROM salas WHERE id = $1 FOR UPDATE",
        [salaId]
      );
      if (salaRes.rows.length === 0) throw new HttpError(404, "Sala não encontrada.");
      const sala = salaRes.rows[0];
      if (sala.fase_atual === "CRIACAO") throw new HttpError(400, "O mundo ainda está em fase de criação.");
      if (sala.estado_jogo?.enviando) throw new HttpError(409, "O Mestre está narrando a resposta.");

      const jogadorRes = await client.query(
        "SELECT id, pronto FROM jogadores WHERE sala_id = $1 AND usuario_id = $2",
        [salaId, usuario.id]
      );
      if (jogadorRes.rows.length === 0) throw new HttpError(403, "Você não faz parte desta sala.");
      if (jogadorRes.rows[0].pronto) throw new HttpError(409, "Cancele sua confirmação antes de editar o rascunho.");

      const textoAtual = typeof sala.estado_jogo?.rascunhoCompartilhado === "string"
        ? sala.estado_jogo.rascunhoCompartilhado
        : "";
      const textoMesclado = mesclarRascunhos(base, texto, textoAtual);
      if (textoMesclado.length > MAX_RASCUNHO_LENGTH) {
        throw new HttpError(413, `O rascunho pode ter no máximo ${MAX_RASCUNHO_LENGTH} caracteres.`);
      }

      await client.query(
        `UPDATE salas
         SET estado_jogo = jsonb_set(
           CASE WHEN jsonb_typeof(estado_jogo) = 'object' THEN estado_jogo ELSE '{}'::jsonb END,
           '{rascunhoCompartilhado}',
           to_jsonb($1::text),
           true
         ),
         atualizado_em = NOW()
         WHERE id = $2`,
        [textoMesclado, salaId]
      );

      return textoMesclado;
    });

    return sendJson(res, 200, { texto: rascunho });
  } catch (err) {
    return handleError(res, err);
  }
}
