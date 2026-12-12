import { api } from "./api.js";
import { ATRIBUTOS, escapeHtml, formatarMod } from "./dados.js";
import { appState, toast } from "./state.js";

let callbacks = {};
let ultimaSalaRenderizada = null;
let idsMensagensRenderizadas = new Set();
let ultimoErroExibido = "";
let vozAutomatica = false;
let filaNarracao = Promise.resolve();
let enviandoLocal = false;
let rascunhoSincronizado = "";
let timerRascunho = null;
let salvandoRascunho = false;
let rascunhoAlteradoDuranteSalvamento = false;
let rascunhoGeneration = 0;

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

function mesclarRascunhos(base, textoLocal, textoRemoto) {
  if (textoLocal === base) return textoRemoto;
  if (textoRemoto === base || textoLocal === textoRemoto) return textoLocal;

  const edicaoLocal = obterEdicao(base, textoLocal);
  const edicaoRemota = obterEdicao(base, textoRemoto);

  if (edicaoLocal.inicio === edicaoRemota.inicio &&
      edicaoLocal.fim === edicaoRemota.fim &&
      edicaoLocal.inserido && edicaoRemota.inserido) {
    return `${base.slice(0, edicaoLocal.inicio)}${edicaoRemota.inserido}${edicaoLocal.inserido}${base.slice(edicaoLocal.fim)}`;
  }

  const edicoesIndependentes =
    edicaoLocal.fim <= edicaoRemota.inicio || edicaoRemota.fim <= edicaoLocal.inicio;
  if (!edicoesIndependentes) return textoLocal;

  return [edicaoLocal, edicaoRemota]
    .sort((a, b) => b.inicio - a.inicio)
    .reduce(
      (texto, edicao) => texto.slice(0, edicao.inicio) + edicao.inserido + texto.slice(edicao.fim),
      base
    );
}

function atualizarTextarea(textarea, texto) {
    if (textarea.value === texto) return;
    const inicio = textarea.selectionStart;
    const fim = textarea.selectionEnd;
    const direcao = textarea.selectionDirection;
    textarea.value = texto;
    textarea.setSelectionRange(
      Math.min(inicio, texto.length),
      Math.min(fim, texto.length),
      direcao
    );
}

function agendarSalvamentoRascunho() {
  if (timerRascunho) clearTimeout(timerRascunho);
  timerRascunho = setTimeout(salvarRascunho, 250);
}

async function salvarRascunho() {
  timerRascunho = null;
  const salaId = appState.salaAtualId;
  const textarea = document.getElementById("jogo-input-acao");
  if (!salaId || !textarea || textarea.disabled || salvandoRascunho) return;

  const textoEnviado = textarea.value;
  if (textoEnviado === rascunhoSincronizado) return;

  const generation = rascunhoGeneration;
  salvandoRascunho = true;
  rascunhoAlteradoDuranteSalvamento = false;
  const base = rascunhoSincronizado;
  try {
    const resposta = await api.salvarRascunho({ salaId, base, texto: textoEnviado });
    if (generation !== rascunhoGeneration) return;
    const textoAtual = textarea.value;
    rascunhoSincronizado = resposta.texto;
    if (textoAtual === textoEnviado) {
      atualizarTextarea(textarea, resposta.texto);
    } else {
      const mesclado = mesclarRascunhos(textoEnviado, textoAtual, resposta.texto);
      atualizarTextarea(textarea, mesclado);
      if (mesclado !== resposta.texto) rascunhoAlteradoDuranteSalvamento = true;
    }
  } catch (err) {
    if (generation === rascunhoGeneration && err.status !== 409) {
      toast(`Falha ao sincronizar o rascunho: ${err.message}`, "erro");
    }
  } finally {
    if (generation === rascunhoGeneration) {
      salvandoRascunho = false;
      if (rascunhoAlteradoDuranteSalvamento || textarea.value !== rascunhoSincronizado) {
        agendarSalvamentoRascunho();
      }
    }
  }
}

function sincronizarRascunhoCompartilhado(texto) {
  const textarea = document.getElementById("jogo-input-acao");
  if (!textarea || texto === rascunhoSincronizado) return;

  const textoLocal = textarea.value;
  if (timerRascunho || salvandoRascunho || document.activeElement === textarea) {
    const mesclado = mesclarRascunhos(rascunhoSincronizado, textoLocal, texto);
    atualizarTextarea(textarea, mesclado);
    rascunhoSincronizado = texto;
    if (mesclado !== texto) agendarSalvamentoRascunho();
    return;
  }

  rascunhoSincronizado = texto;
  atualizarTextarea(textarea, texto);
}

function formatarTextoNarrativo(texto) {
  const seguro = escapeHtml(String(texto || "").trim());
  const comNegrito = seguro.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  const comItalico = comNegrito.replace(/\*(.+?)\*/g, "<em>$1</em>");
  const paragrafos = comItalico
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/\n/g, "<br />")}</p>`)
    .join("");
  return paragrafos || `<p>${comItalico}</p>`;
}

function narrarTexto(texto, btnEl = null) {
  if (!texto) return;
  filaNarracao = filaNarracao
    .then(async () => {
      if (btnEl) {
        btnEl.disabled = true;
        btnEl.textContent = "⏳ Gerando...";
      }
      const blob = await api.narrarTexto(texto);
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      if (btnEl) {
        btnEl.textContent = "🔊 Tocando...";
      }
      await new Promise((resolve) => {
        audio.addEventListener("ended", () => {
          URL.revokeObjectURL(url);
          resolve();
        }, { once: true });
        audio.addEventListener("error", () => {
          URL.revokeObjectURL(url);
          resolve();
        }, { once: true });
        audio.play().catch(() => {
          toast("Clique em 'Ouvir' para reproduzir a narração (bloqueio automático do navegador).", "info");
          resolve();
        });
      });
    })
    .catch((err) => {
      toast(`Falha na narração: ${err.message}`, "erro");
    })
    .finally(() => {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = "🔊 Ouvir";
      }
    });
}

function criarCardMensagem(msg) {
  const card = document.createElement("article");

  if (msg.tipo === "sistema") {
    card.className = "msg-card msg-sistema";
    card.textContent = msg.conteudo;
    return card;
  }

  const ehMestre = msg.autor === "mestre";
  card.className = `msg-card ${ehMestre ? "msg-mestre" : "msg-acao"}`;

  const cabecalho = document.createElement("div");
  cabecalho.className = "msg-cabecalho";

  const autorSpan = document.createElement("span");
  autorSpan.className = "msg-autor";
  autorSpan.textContent = ehMestre ? "Mestre do RPG" : msg.autor;
  cabecalho.appendChild(autorSpan);

  if (ehMestre) {
    const btnOuvir = document.createElement("button");
    btnOuvir.type = "button";
    btnOuvir.className = "btn-ouvir-msg";
    btnOuvir.textContent = "🔊 Ouvir";
    btnOuvir.addEventListener("click", () => narrarTexto(msg.conteudo, btnOuvir));
    cabecalho.appendChild(btnOuvir);
  }

  const corpo = document.createElement("div");
  corpo.className = "msg-corpo";
  corpo.innerHTML = formatarTextoNarrativo(msg.conteudo);

  card.appendChild(cabecalho);
  card.appendChild(corpo);
  return card;
}

export function resetarJogoUI() {
  rascunhoGeneration++;
  if (timerRascunho) clearTimeout(timerRascunho);
  timerRascunho = null;
  rascunhoSincronizado = "";
  salvandoRascunho = false;
  rascunhoAlteradoDuranteSalvamento = false;
  ultimaSalaRenderizada = null;
  idsMensagensRenderizadas.clear();
  ultimoErroExibido = "";
  const feed = document.getElementById("jogo-feed");
  if (feed) feed.innerHTML = "";
  const textarea = document.getElementById("jogo-input-acao");
  if (textarea) textarea.value = "";
}

export function initJogo(cbs) {
  callbacks = cbs || {};

  const form = document.getElementById("form-jogo-acao");
  const textarea = document.getElementById("jogo-input-acao");
  const btnCancelar = document.getElementById("btn-jogo-cancelar");
  const btnForcar = document.getElementById("btn-jogo-forcar");
  const btnVoz = document.getElementById("btn-jogo-voz-toggle");

  btnVoz.addEventListener("click", () => {
    vozAutomatica = !vozAutomatica;
    btnVoz.textContent = vozAutomatica ? "🔊 Voz: Ligada" : "🔇 Voz: Desligada";
    btnVoz.classList.toggle("btn-primario", vozAutomatica);
    btnVoz.classList.toggle("btn-secundario", !vozAutomatica);
  });

  textarea.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  textarea.addEventListener("input", agendarSalvamentoRascunho);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const salaId = appState.salaAtualId;
    if (!salaId || enviandoLocal) return;

    const acao = textarea.value.trim();
    if (!acao) {
      toast("Escreva a ação do seu personagem primeiro.", "erro");
      return;
    }

    if (timerRascunho) clearTimeout(timerRascunho);
    timerRascunho = null;
    enviandoLocal = true;
    atualizarBotaoEstado();
    try {
      const res = await api.enviarAcao({ salaId, acao, acaoTipo: "confirmar" });
      if (res.status === "enviado") {
        textarea.value = "";
      } else if (res.status === "aguardando") {
        toast("Ação confirmada! Aguardando os outros jogadores...", "sucesso");
      }
      if (callbacks.forcarAtualizacao) await callbacks.forcarAtualizacao();
    } catch (err) {
      toast(err.message, "erro");
    } finally {
      enviandoLocal = false;
      atualizarBotaoEstado();
    }
  });

  btnCancelar.addEventListener("click", async () => {
    const salaId = appState.salaAtualId;
    if (!salaId || enviandoLocal) return;
    enviandoLocal = true;
    try {
      await api.enviarAcao({ salaId, acaoTipo: "cancelar" });
      toast("Confirmação cancelada.");
      if (callbacks.forcarAtualizacao) await callbacks.forcarAtualizacao();
    } catch (err) {
      toast(err.message, "erro");
    } finally {
      enviandoLocal = false;
    }
  });

  btnForcar.addEventListener("click", async () => {
    const salaId = appState.salaAtualId;
    if (!salaId || enviandoLocal) return;
    enviandoLocal = true;
    if (timerRascunho) clearTimeout(timerRascunho);
    timerRascunho = null;
    try {
      const acao = textarea.value.trim();
      const res = await api.enviarAcao({ salaId, acao, acaoTipo: "forcar" });
      if (res.status === "enviado") textarea.value = "";
      if (callbacks.forcarAtualizacao) await callbacks.forcarAtualizacao();
    } catch (err) {
      toast(err.message, "erro");
    } finally {
      enviandoLocal = false;
    }
  });
}

function atualizarBotaoEstado() {
  const btn = document.getElementById("btn-jogo-enviar");
  if (btn && enviandoLocal) {
    btn.disabled = true;
    btn.textContent = "Enviando...";
  }
}

function renderizarFichaLateral(eu) {
  const box = document.getElementById("jogo-minha-ficha");
  const f = eu?.ficha_personagem;
  if (!f) {
    box.innerHTML = `<p class="texto-ajuda">Personagem não encontrado.</p>`;
    return;
  }

  const armas = (f.inventario?.armas || []).map((a) => `${a.nome} (${a.dadoDano})`).join(", ") || "Nenhuma";
  const mochila = (f.inventario?.mochila || []).map((m) => `${m.nome} x${m.quantidade || 1}`).join(", ") || "Vazia";
  const magias = (f.habilidades?.magias || []).map((m) => m.nome).join(", ");

  box.innerHTML = `
    <div class="jogo-ficha-cabecalho">
      <div>
        <h2 class="jogo-ficha-nome">${escapeHtml(f.identidade.nome)}</h2>
        <div class="jogo-ficha-sub">${escapeHtml(f.identidade.raca)} ${escapeHtml(f.identidade.classe)} • Nível ${f.nivel}</div>
      </div>
      <span class="badge badge-ouro">${f.dinheiro ?? 0} po</span>
    </div>

    <div class="jogo-stats-grid">
      <div class="jogo-stat-box">
        <span class="jogo-stat-label">PV</span>
        <span class="jogo-stat-valor">${f.combate.hpAtual}/${f.hpMaximo}</span>
      </div>
      <div class="jogo-stat-box">
        <span class="jogo-stat-label">CA</span>
        <span class="jogo-stat-valor">${f.combate.classeArmadura}</span>
      </div>
      <div class="jogo-stat-box">
        <span class="jogo-stat-label">Passos</span>
        <span class="jogo-stat-valor">${f.combate.passosPorTurno}</span>
      </div>
      <div class="jogo-stat-box">
        <span class="jogo-stat-label">Inic.</span>
        <span class="jogo-stat-valor">${formatarMod(f.combate.iniciativa)}</span>
      </div>
    </div>

    <div class="jogo-atributos-grid">
      ${ATRIBUTOS.map(
        (a) => `<div class="jogo-attr-pill"><span>${a.sigla}</span><strong>${formatarMod(f.atributos[a.chave])}</strong></div>`
      ).join("")}
    </div>

    <div class="jogo-inventario-box">
      <div><strong>Armas:</strong> ${escapeHtml(armas)}</div>
      <div><strong>Mochila:</strong> ${escapeHtml(mochila)}</div>
      ${magias ? `<div><strong>Magias:</strong> ${escapeHtml(magias)}</div>` : ""}
    </div>
  `;
}

function renderizarGrupoLateral(jogadores) {
  const lista = document.getElementById("jogo-lista-grupo");
  lista.innerHTML = "";

  for (const j of jogadores) {
    const f = j.ficha_personagem;
    const item = document.createElement("div");
    item.className = "jogo-colega-item";

    const statusPronto = j.pronto
      ? `<span class="badge badge-verde">✓ Pronto</span>`
      : j.online
      ? `<span class="badge badge-neutro">Online</span>`
      : `<span class="badge badge-neutro">Offline</span>`;

    item.innerHTML = `
      <div class="jogo-colega-topo">
        <span class="jogo-colega-nome">
          <span class="${j.online ? "dot-online" : "dot-offline"}"></span>
          ${escapeHtml(f?.identidade?.nome || j.nome_usuario)}
          ${j.ehVoce ? `<span class="badge badge-azul">Você</span>` : ""}
        </span>
        ${statusPronto}
      </div>
      ${
        f
          ? `<div class="jogo-colega-detalhe">${escapeHtml(f.identidade.raca)} ${escapeHtml(f.identidade.classe)} • PV ${f.combate.hpAtual}/${f.hpMaximo} • CA ${f.combate.classeArmadura}</div>`
          : ""
      }
    `;
    lista.appendChild(item);
  }
}

export function renderizarJogo(snapshot) {
  appState.salaSnapshot = snapshot;
  const { sala, jogadores, resumo, historico = [] } = snapshot;

  if (ultimaSalaRenderizada !== sala.id) {
    resetarJogoUI();
    ultimaSalaRenderizada = sala.id;
  }
  sincronizarRascunhoCompartilhado(sala.estado_jogo?.rascunhoCompartilhado || "");

  document.getElementById("jogo-titulo-mundo").textContent = sala.nome_mundo;
  document.getElementById("jogo-meta-mundo").textContent =
    `Código: ${sala.codigo_convite} • Turnos: ${sala.estado_jogo?.estatisticasSessao?.turnosJogados || 0} • ${resumo.onlineCount}/${resumo.totalJogadores} online`;

  const eu = jogadores.find((j) => j.ehVoce);
  renderizarFichaLateral(eu);
  renderizarGrupoLateral(jogadores);

  const feed = document.getElementById("jogo-feed");
  let adicionouMensagem = false;
  const jaTinhaMensagens = idsMensagensRenderizadas.size > 0;

  for (const msg of historico) {
    const key = String(msg.id);
    if (idsMensagensRenderizadas.has(key)) continue;
    idsMensagensRenderizadas.add(key);

    const card = criarCardMensagem(msg);
    feed.appendChild(card);
    adicionouMensagem = true;

    if (vozAutomatica && jaTinhaMensagens && msg.autor === "mestre") {
      narrarTexto(msg.conteudo);
    }
  }

  const enviandoIA = Boolean(sala.estado_jogo?.enviando);
  let digitandoEl = document.getElementById("jogo-digitando-mestre");
  if (enviandoIA) {
    if (!digitandoEl) {
      digitandoEl = document.createElement("div");
      digitandoEl.id = "jogo-digitando-mestre";
      digitandoEl.className = "digitando-mestre";
      digitandoEl.textContent = "O Mestre está narrando os acontecimentos...";
      feed.appendChild(digitandoEl);
      adicionouMensagem = true;
    }
  } else if (digitandoEl) {
    digitandoEl.remove();
  }

  if (adicionouMensagem) {
    feed.scrollTop = feed.scrollHeight;
  }

  const erroServidor = sala.estado_jogo?.ultimoErro || "";
  if (erroServidor && erroServidor !== ultimoErroExibido) {
    ultimoErroExibido = erroServidor;
    toast(`Erro do Mestre: ${erroServidor}`, "erro");
  } else if (!erroServidor) {
    ultimoErroExibido = "";
  }

  // Controles do composer
  const textarea = document.getElementById("jogo-input-acao");
  const btnEnviar = document.getElementById("btn-jogo-enviar");
  const btnCancelar = document.getElementById("btn-jogo-cancelar");
  const btnForcar = document.getElementById("btn-jogo-forcar");
  const statusTexto = document.getElementById("jogo-status-texto");

  const onlineVivos = jogadores.filter((j) => j.online && j.vivo !== false);
  const totalNecessario = Math.max(1, onlineVivos.length);
  const prontosCount = jogadores.filter((j) => j.pronto).length;
  const euPronto = Boolean(eu?.pronto);

  if (euPronto && eu?.acao_pendente && !textarea.value.trim()) {
    textarea.value = eu.acao_pendente;
  }

  if (enviandoIA || enviandoLocal) {
    textarea.disabled = true;
    btnEnviar.disabled = true;
    btnEnviar.textContent = "Narrando...";
    btnCancelar.classList.add("tela-oculta");
    btnForcar.classList.add("tela-oculta");
    statusTexto.textContent = "O Mestre está preparando a resposta...";
    return;
  }

  if (euPronto) {
    textarea.disabled = true;
    btnEnviar.disabled = true;
    btnEnviar.textContent = `Pronto (${prontosCount}/${totalNecessario})`;
    btnCancelar.classList.remove("tela-oculta");
    statusTexto.textContent = `Sua ação foi confirmada (${prontosCount}/${totalNecessario}). Aguardando os colegas...`;
  } else {
    textarea.disabled = false;
    btnEnviar.disabled = false;
    btnEnviar.textContent = totalNecessario === 1 ? "Enviar ao Mestre" : `Confirmar Ação (${prontosCount}/${totalNecessario})`;
    btnCancelar.classList.add("tela-oculta");
    statusTexto.textContent =
      totalNecessario === 1
        ? "Modo solo online — sua ação vai direto para o Mestre."
        : `Prontos: ${prontosCount}/${totalNecessario} jogadores online.`;
  }

  if (resumo.souLider && totalNecessario > 1 && prontosCount > 0 && prontosCount < totalNecessario) {
    btnForcar.classList.remove("tela-oculta");
  } else {
    btnForcar.classList.add("tela-oculta");
  }
}
