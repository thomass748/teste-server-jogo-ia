import { api } from "./api.js";
import { ATRIBUTOS, escapeHtml, formatarMod } from "./dados.js";
import { appState, toast } from "./state.js";

let callbacks = {};

export function initEsperaMundo(cbs) {
  callbacks = cbs;

  document.getElementById("btn-espera-copiar-codigo").addEventListener("click", async () => {
    const codigo = appState.salaSnapshot?.sala?.codigo_convite;
    if (!codigo) return;
    try {
      await navigator.clipboard.writeText(codigo);
      toast(`Código ${codigo} copiado!`, "sucesso");
    } catch {
      toast(`Código do grupo: ${codigo}`);
    }
  });

  document.getElementById("btn-continuar-mundo").addEventListener("click", async () => {
    const btn = document.getElementById("btn-continuar-mundo");
    const salaId = appState.salaAtualId;
    if (!salaId) return;

    btn.disabled = true;
    try {
      const res = await api.continuarMundo(salaId);
      appState.ultimaAberturaObservada = res.ultimaAberturaSessao;
      callbacks.abrirJogo(salaId);
    } catch (err) {
      toast(err.message, "erro");
    } finally {
      btn.disabled = false;
    }
  });
}

export function renderizarEsperaMundo(snapshot) {
  appState.salaSnapshot = snapshot;
  const { sala, jogadores, resumo } = snapshot;

  const aberturaAtual = Number(sala.estado_jogo?.ultimaAberturaSessao || 0);
  if (appState.ultimaAberturaObservada === null) {
    appState.ultimaAberturaObservada = aberturaAtual;
  } else if (aberturaAtual > appState.ultimaAberturaObservada) {
    appState.ultimaAberturaObservada = aberturaAtual;
    toast(`${sala.estado_jogo?.ultimoInicioPor || "Um jogador"} iniciou a sessão!`, "sucesso");
    callbacks.abrirJogo(sala.id);
    return;
  }

  document.getElementById("titulo-espera-mundo").textContent = sala.nome_mundo;
  document.getElementById("espera-contagem-online").textContent = `${resumo.onlineCount} / ${resumo.totalJogadores} online`;
  document.getElementById("espera-codigo-mundo").textContent = sala.codigo_convite;
  document.getElementById("espera-tema-mundo").textContent = sala.estado_jogo?.mundo?.tema || "Fantasia Medieval";
  document.getElementById("espera-fase-mundo").textContent = sala.fase_atual;
  document.getElementById("espera-local-mundo").textContent = sala.estado_jogo?.mundo?.localAtual || "A definir no início da narrativa";
  document.getElementById("espera-turnos-mundo").textContent = String(sala.estado_jogo?.estatisticasSessao?.turnosJogados || 0);
  document.getElementById("espera-inimigos-mundo").textContent = String(sala.estado_jogo?.estatisticasSessao?.inimigosDerrotados || 0);
  document.getElementById("espera-criado-mundo").textContent = new Date(sala.criado_em).toLocaleDateString("pt-BR");

  document.getElementById("espera-texto-presenca").textContent =
    resumo.onlineCount === resumo.totalJogadores
      ? "Todos os aventureiros deste mundo estão online agora! Clique abaixo para continuar."
      : `${resumo.onlineCount} de ${resumo.totalJogadores} online agora — o botão está liberado para vocês jogarem mesmo se alguém não puder comparecer hoje.`;

  const lista = document.getElementById("lista-personagens-mundo");
  lista.innerHTML = "";

  for (const j of jogadores) {
    const f = j.ficha_personagem;
    const card = document.createElement("article");
    card.className = `card-personagem-mundo ${j.online ? "online-ativo" : ""}`;

    const pills = f
      ? ATRIBUTOS.map((a) => `<span class="pill-attr">${a.sigla} <strong>${formatarMod(f.atributos[a.chave])}</strong></span>`).join("")
      : "";

    card.innerHTML = `
      <div class="personagem-mundo-topo">
        <div>
          <h3 class="personagem-mundo-nome">${escapeHtml(f?.identidade?.nome || "Sem personagem")}</h3>
          <div class="personagem-mundo-sub">
            Jogador: <strong>${escapeHtml(j.nome_usuario)}</strong>
            ${f ? ` • ${escapeHtml(f.identidade.raca)} ${escapeHtml(f.identidade.classe)} • Nível ${f.nivel}` : ""}
          </div>
        </div>
        <div class="acoes-topo">
          ${j.eh_lider ? `<span class="badge badge-ouro">Líder</span>` : ""}
          <span class="badge ${j.online ? "badge-verde" : "badge-neutro"}">
            <span class="${j.online ? "dot-online" : "dot-offline"}"></span>
            ${j.online ? (j.telaAtual === "JOGO" ? "No Jogo" : "Online aqui") : "Offline"}
          </span>
        </div>
      </div>
      ${f ? `
        <div class="personagem-status-grid">
          <div class="stat-mini"><span class="stat-mini-label">PV</span><span class="stat-mini-valor">${f.combate.hpAtual} / ${f.hpMaximo}</span></div>
          <div class="stat-mini"><span class="stat-mini-label">CA</span><span class="stat-mini-valor">${f.combate.classeArmadura}</span></div>
          <div class="stat-mini"><span class="stat-mini-label">Passos</span><span class="stat-mini-valor">${f.combate.passosPorTurno}</span></div>
          <div class="stat-mini"><span class="stat-mini-label">Iniciativa</span><span class="stat-mini-valor">${formatarMod(f.combate.iniciativa)}</span></div>
        </div>
        <div class="personagem-atributos-linha">${pills}</div>
      ` : ""}
    `;
    lista.appendChild(card);
  }
}

export function renderizarJogoPlaceholder(snapshot) {
  appState.salaSnapshot = snapshot;
  const { sala, jogadores } = snapshot;
  document.getElementById("titulo-jogo-placeholder").textContent = sala.nome_mundo;

  const grid = document.getElementById("placeholder-grupo-resumo");
  grid.innerHTML = jogadores
    .map((j) => {
      const f = j.ficha_personagem;
      return `
        <div class="placeholder-membro-card">
          <strong>${escapeHtml(f?.identidade?.nome || j.nome_usuario)}</strong>
          <span>${escapeHtml(f?.identidade?.raca || "")} ${escapeHtml(f?.identidade?.classe || "")}</span>
          <span>Jogador: ${escapeHtml(j.nome_usuario)} • ${j.online ? "● Online" : "○ Offline"}</span>
        </div>
      `;
    })
    .join("");

  document.getElementById("placeholder-json-preview").textContent = JSON.stringify(
    {
      sala: { id: sala.id, codigo_convite: sala.codigo_convite, nome_mundo: sala.nome_mundo, fase_atual: sala.fase_atual },
      estado_jogo: sala.estado_jogo,
      jogadores: jogadores.map((j) => ({ id: j.id, slot: j.slot, nome_usuario: j.nome_usuario, eh_lider: j.eh_lider, ficha_personagem: j.ficha_personagem }))
    },
    null,
    2
  );
}
