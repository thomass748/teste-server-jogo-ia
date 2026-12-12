import { api } from "./api.js";
import { escapeHtml } from "./dados.js";
import { toast } from "./state.js";

let callbacks = {};

export function initLobby(cbs) {
  callbacks = cbs;

  document.getElementById("btn-lobby-atualizar").addEventListener("click", () => carregarLobby());

  document.getElementById("form-criar-sala").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("input-nome-mundo");
    const erroEl = document.getElementById("criar-sala-erro");
    const btn = document.getElementById("btn-criar-sala");
    erroEl.classList.add("tela-oculta");

    const nomeMundo = input.value.trim();
    if (nomeMundo.length < 2) {
      erroEl.textContent = "Informe um nome com pelo menos 2 caracteres.";
      erroEl.classList.remove("tela-oculta");
      return;
    }

    btn.disabled = true;
    try {
      const { sala } = await api.criarSala(nomeMundo);
      input.value = "";
      toast(`Sala criada! Código do grupo: ${sala.codigo_convite}`, "sucesso");
      callbacks.abrirSalaCriacao(sala.id);
    } catch (err) {
      erroEl.textContent = err.message;
      erroEl.classList.remove("tela-oculta");
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("form-entrar-sala").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("input-codigo-sala");
    const erroEl = document.getElementById("entrar-sala-erro");
    const btn = document.getElementById("btn-entrar-sala");
    erroEl.classList.add("tela-oculta");

    const codigo = input.value.trim().toUpperCase();
    if (!codigo) {
      erroEl.textContent = "Digite o código do grupo.";
      erroEl.classList.remove("tela-oculta");
      return;
    }

    btn.disabled = true;
    try {
      const { sala } = await api.entrarSala(codigo);
      input.value = "";
      toast(`Você entrou em "${sala.nome_mundo}"!`, "sucesso");
      if (sala.fase_atual === "CRIACAO") callbacks.abrirSalaCriacao(sala.id);
      else callbacks.abrirEsperaMundo(sala.id);
    } catch (err) {
      erroEl.textContent = err.message;
      erroEl.classList.remove("tela-oculta");
    } finally {
      btn.disabled = false;
    }
  });
}

function renderCardMundo(item, ehCriacao) {
  const card = document.createElement("article");
  card.className = "card-mundo";

  const chips = item.jogadores
    .map((j) => `<span class="chip-membro">${escapeHtml(j.nome_personagem || j.nome_usuario)}</span>`)
    .join("");

  const badgeStatus = ehCriacao
    ? `<span class="badge badge-azul">Em Criação (${item.total_prontos}/${item.total_jogadores})</span>`
    : `<span class="badge badge-verde">${item.online_agora}/${item.total_jogadores} online</span>`;

  card.innerHTML = `
    <div class="card-mundo-topo">
      <h3 class="card-mundo-titulo">${escapeHtml(item.nome_mundo)}</h3>
      ${badgeStatus}
    </div>
    <div class="card-mundo-meta">
      <span>Código: <strong>${escapeHtml(item.codigo_convite)}</strong></span>
      ${item.meu_personagem ? `<span>• Seu herói: <strong>${escapeHtml(item.meu_personagem.nome)}</strong> (${escapeHtml(item.meu_personagem.classe)})</span>` : ""}
    </div>
    <div class="card-mundo-grupo">${chips}</div>
    <div class="card-mundo-rodape">
      <span class="texto-ajuda-mini">${ehCriacao ? "Aguardando criar mundo" : `Fase: ${escapeHtml(item.fase_atual)}`}</span>
      <button type="button" class="btn ${ehCriacao ? "btn-secundario" : "btn-primario"} btn-compacto">
        ${ehCriacao ? "Voltar à Sala" : "Abrir Mundo →"}
      </button>
    </div>
  `;

  card.querySelector("button").addEventListener("click", () => {
    if (ehCriacao) callbacks.abrirSalaCriacao(item.id);
    else callbacks.abrirEsperaMundo(item.id);
  });

  return card;
}

export async function carregarLobby() {
  const listaSalvos = document.getElementById("lista-mundos-salvos");
  const contSalvos = document.getElementById("contador-mundos-salvos");
  const secaoCriacao = document.getElementById("secao-salas-criacao");
  const listaCriacao = document.getElementById("lista-salas-criacao");
  const contCriacao = document.getElementById("contador-salas-criacao");

  listaSalvos.innerHTML = `<div class="estado-vazio">Carregando seus mundos...</div>`;

  try {
    const { mundosSalvos, salasEmCriacao } = await api.minhasSalas();

    contSalvos.textContent = String(mundosSalvos.length);
    listaSalvos.innerHTML = "";
    if (mundosSalvos.length === 0) {
      listaSalvos.innerHTML = `<div class="estado-vazio">Você ainda não tem nenhum mundo salvo. Crie uma sala acima ou entre com um código!</div>`;
    } else {
      mundosSalvos.forEach((m) => listaSalvos.appendChild(renderCardMundo(m, false)));
    }

    contCriacao.textContent = String(salasEmCriacao.length);
    listaCriacao.innerHTML = "";
    secaoCriacao.classList.toggle("tela-oculta", salasEmCriacao.length === 0);
    salasEmCriacao.forEach((s) => listaCriacao.appendChild(renderCardMundo(s, true)));
  } catch (err) {
    listaSalvos.innerHTML = `<div class="estado-vazio">${escapeHtml(err.message)}</div>`;
  }
}
