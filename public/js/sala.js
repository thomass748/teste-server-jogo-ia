import { api } from "./api.js";
import { escapeHtml } from "./dados.js";
import { appState, toast } from "./state.js";

let callbacks = {};

export function initSala(cbs) {
  callbacks = cbs;

  document.getElementById("btn-copiar-codigo").addEventListener("click", async () => {
    const codigo = appState.salaSnapshot?.sala?.codigo_convite;
    if (!codigo) return;
    try {
      await navigator.clipboard.writeText(codigo);
      toast(`Código ${codigo} copiado!`, "sucesso");
    } catch {
      toast(`Código do grupo: ${codigo}`);
    }
  });

  document.getElementById("btn-criar-mundo").addEventListener("click", async () => {
    const btn = document.getElementById("btn-criar-mundo");
    const salaId = appState.salaAtualId;
    if (!salaId) return;

    btn.disabled = true;
    try {
      await api.criarMundo(salaId);
      toast("Mundo criado e salvo na Tela Inicial!", "sucesso");
      callbacks.aoMundoCriado(salaId);
    } catch (err) {
      toast(err.message, "erro");
      btn.disabled = false;
    }
  });
}

export function renderizarSalaCriacao(snapshot) {
  appState.salaSnapshot = snapshot;
  const { sala, jogadores, resumo } = snapshot;

  if (sala.fase_atual !== "CRIACAO") {
    callbacks.aoMundoCriado(sala.id);
    return;
  }

  document.getElementById("titulo-sala").textContent = sala.nome_mundo;
  document.getElementById("sala-codigo-convite").textContent = sala.codigo_convite;
  document.getElementById("sala-contagem-jogadores").textContent = `${resumo.totalJogadores} / ${resumo.maxJogadores}`;

  const lista = document.getElementById("lista-jogadores-sala");
  lista.innerHTML = "";

  for (const j of jogadores) {
    const card = document.createElement("article");
    card.className = `card-jogador-sala ${j.ehVoce ? "eh-voce" : ""}`;

    const nomePersonagemHtml = j.personagemCriado
      ? `<div class="card-jogador-personagem">⚔ ${escapeHtml(j.ficha_personagem.identidade.nome)}</div>
         <div class="card-jogador-detalhe">${escapeHtml(j.ficha_personagem.identidade.raca)} • ${escapeHtml(j.ficha_personagem.identidade.classe)} • PV ${j.ficha_personagem.hpMaximo} • CA ${j.ficha_personagem.combate.classeArmadura}</div>`
      : `<div class="card-jogador-personagem pendente">Personagem ainda não criado</div>`;

    const acaoHtml = j.ehVoce && !j.personagemCriado
      ? `<button type="button" class="btn btn-primario btn-criar-personagem-card">Criar Personagem</button>`
      : j.personagemCriado
      ? `<span class="badge badge-verde">✓ Pronto</span>`
      : `<span class="badge badge-neutro">Aguardando</span>`;

    card.innerHTML = `
      <div class="card-jogador-info">
        <div class="card-jogador-linha-topo">
          <span class="${j.online ? "dot-online" : "dot-offline"}" title="${j.online ? "Online" : "Offline"}"></span>
          <span class="card-jogador-usuario">${escapeHtml(j.nome_usuario)}</span>
          ${j.eh_lider ? `<span class="badge badge-ouro">Líder</span>` : ""}
          ${j.ehVoce ? `<span class="badge badge-azul">Você</span>` : ""}
        </div>
        ${nomePersonagemHtml}
      </div>
      <div class="card-jogador-acoes">${acaoHtml}</div>
    `;

    const btnCriarPers = card.querySelector(".btn-criar-personagem-card");
    if (btnCriarPers) {
      btnCriarPers.addEventListener("click", () => callbacks.abrirCriacaoPersonagem());
    }

    lista.appendChild(card);
  }

  for (let vaga = jogadores.length + 1; vaga <= resumo.maxJogadores; vaga++) {
    const vazio = document.createElement("div");
    vazio.className = "card-jogador-sala slot-vazio";
    vazio.textContent = `Vaga ${vaga} disponível — compartilhe o código ${sala.codigo_convite}`;
    lista.appendChild(vazio);
  }

  const pct = resumo.totalJogadores > 0 ? Math.round((resumo.personagensCriados / resumo.totalJogadores) * 100) : 0;
  document.getElementById("sala-progresso-texto").textContent = `${resumo.personagensCriados} / ${resumo.totalJogadores}`;
  document.getElementById("sala-progresso-barra").style.width = `${pct}%`;

  const btnCriarMundo = document.getElementById("btn-criar-mundo");
  const statusEl = document.getElementById("sala-status-criar-mundo");

  if (resumo.souLider) {
    btnCriarMundo.classList.remove("tela-oculta");
    btnCriarMundo.disabled = !resumo.podeCriarMundo;
    if (resumo.todosPersonagensCriados) {
      statusEl.textContent = "Todos os jogadores criaram seus personagens! Você já pode criar o mundo.";
    } else {
      const faltam = jogadores.filter((j) => !j.personagemCriado).map((j) => j.nome_usuario).join(", ");
      statusEl.textContent = `Aguardando criar personagem: ${faltam}.`;
    }
  } else {
    btnCriarMundo.classList.add("tela-oculta");
    statusEl.textContent = resumo.todosPersonagensCriados
      ? "Todos estão prontos! Aguardando o líder clicar em Criar Mundo..."
      : "Crie seu personagem e aguarde o grupo finalizar para o líder criar o mundo.";
  }
}
