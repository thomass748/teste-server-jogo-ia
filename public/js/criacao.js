import { api } from "./api.js";
import { ATRIBUTOS, calcularPrevia, CLASSES, escapeHtml, formatarMod, RACAS } from "./dados.js";
import { appState, toast } from "./state.js";

const PONTOS_TOTAIS = 13;
const MIN_BASE = -1;
const MAX_BASE = 3;
const TETO_FINAL = 5;

let callbacks = {};
let formState = criarEstadoLimpo();

function criarEstadoLimpo() {
  return {
    nome: "",
    raca: "",
    classe: "",
    humanoBonus1: "forca",
    humanoBonus2: "agilidade",
    humanoProficiencia: "percepcao",
    atributosBase: { forca: -1, agilidade: -1, resistencia: -1, inteligencia: -1, percepcao: -1, labia: -1 }
  };
}

function getPontosRestantes() {
  let gastos = 0;
  for (const a of ATRIBUTOS) gastos += formState.atributosBase[a.chave] - MIN_BASE;
  return PONTOS_TOTAIS - gastos;
}

function getBonusRacialMapa() {
  const mapa = {};
  if (!formState.raca) return mapa;
  if (formState.raca === "Humano") {
    if (formState.humanoBonus1) mapa[formState.humanoBonus1] = (mapa[formState.humanoBonus1] || 0) + 1;
    if (formState.humanoBonus2 && formState.humanoBonus2 !== formState.humanoBonus1) {
      mapa[formState.humanoBonus2] = (mapa[formState.humanoBonus2] || 0) + 1;
    }
  } else {
    const r = RACAS.find((item) => item.nome === formState.raca);
    if (r) Object.assign(mapa, r.bonusFixos);
  }
  return mapa;
}

function getAtributosFinais() {
  const bonus = getBonusRacialMapa();
  const finais = {};
  for (const a of ATRIBUTOS) {
    finais[a.chave] = Math.min(TETO_FINAL, formState.atributosBase[a.chave] + (bonus[a.chave] || 0));
  }
  return finais;
}

function getProficientesSet() {
  const set = new Set();
  const c = CLASSES.find((item) => item.nome === formState.classe);
  if (c) c.proficientes.forEach((p) => set.add(p));
  if (formState.raca === "Humano" && formState.humanoProficiencia) set.add(formState.humanoProficiencia);
  return set;
}

function popularSelectsHumano() {
  const s1 = document.getElementById("select-humano-bonus-1");
  const s2 = document.getElementById("select-humano-bonus-2");
  const sp = document.getElementById("select-humano-proficiencia");

  const classeObj = CLASSES.find((c) => c.nome === formState.classe);
  const profsClasse = new Set(classeObj ? classeObj.proficientes : []);

  if (profsClasse.has(formState.humanoProficiencia)) {
    const livre = ATRIBUTOS.find((a) => !profsClasse.has(a.chave));
    if (livre) formState.humanoProficiencia = livre.chave;
  }

  s1.innerHTML = ATRIBUTOS.map((a) => `<option value="${a.chave}" ${a.chave === formState.humanoBonus1 ? "selected" : ""}>${a.nome} (${a.sigla})</option>`).join("");
  s2.innerHTML = ATRIBUTOS.map((a) => `<option value="${a.chave}" ${a.chave === formState.humanoBonus2 ? "selected" : ""} ${a.chave === formState.humanoBonus1 ? "disabled" : ""}>${a.nome} (${a.sigla})</option>`).join("");
  sp.innerHTML = ATRIBUTOS.map((a) => `<option value="${a.chave}" ${a.chave === formState.humanoProficiencia ? "selected" : ""} ${profsClasse.has(a.chave) ? "disabled" : ""}>${a.nome} (${a.sigla})${profsClasse.has(a.chave) ? " — já da classe" : ""}</option>`).join("");
}

function renderizarRacas() {
  const container = document.getElementById("container-racas");
  container.innerHTML = "";
  for (const r of RACAS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `card-opcao ${formState.raca === r.nome ? "selecionado" : ""}`;
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(formState.raca === r.nome));
    btn.innerHTML = `
      <div class="card-opcao-titulo"><span>${escapeHtml(r.nome)}</span><span class="badge badge-neutro">${r.passos} passos</span></div>
      <div class="card-opcao-sub">${escapeHtml(r.resumoBonus)}</div>
      <div class="card-opcao-desc">${escapeHtml(r.habilidade)}</div>
    `;
    btn.addEventListener("click", () => {
      formState.raca = r.nome;
      atualizarUI();
    });
    container.appendChild(btn);
  }
}

function renderizarClasses() {
  const container = document.getElementById("container-classes");
  container.innerHTML = "";
  for (const c of CLASSES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `card-opcao ${formState.classe === c.nome ? "selecionado" : ""}`;
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(formState.classe === c.nome));
    btn.innerHTML = `
      <div class="card-opcao-titulo"><span>${escapeHtml(c.nome)}</span><span class="badge badge-ouro">d${c.dadoVida}</span></div>
      <div class="card-opcao-sub">Proficiente: ${c.proficientes.map((p) => p.toUpperCase().slice(0, 3)).join(", ")}</div>
      <div class="card-opcao-desc">${escapeHtml(c.habilidade)}</div>
      <div class="card-opcao-kit">Kit: ${escapeHtml(c.kitResumo)}</div>
    `;
    btn.addEventListener("click", () => {
      formState.classe = c.nome;
      atualizarUI();
    });
    container.appendChild(btn);
  }
}

function renderizarAtributos() {
  const container = document.getElementById("container-atributos-criacao");
  const restantes = getPontosRestantes();
  const bonusMapa = getBonusRacialMapa();
  const profs = getProficientesSet();

  document.getElementById("criacao-pontos-restantes").textContent = String(restantes);
  container.innerHTML = "";

  for (const attr of ATRIBUTOS) {
    const base = formState.atributosBase[attr.chave];
    const bonus = bonusMapa[attr.chave] || 0;
    const finalVal = Math.min(TETO_FINAL, base + bonus);

    const card = document.createElement("div");
    card.className = "card-atributo";
    card.innerHTML = `
      <div class="card-atributo-topo">
        <div>
          <span class="atributo-nome">${attr.nome}</span>
          <span class="atributo-sigla">(${attr.sigla})</span>
        </div>
        ${profs.has(attr.chave) ? `<span class="badge badge-verde">Proficiente</span>` : ""}
      </div>
      <p class="atributo-uso">${attr.uso}</p>
      <div class="atributo-controles">
        <button type="button" class="btn-stepper btn-menos" ${base <= MIN_BASE ? "disabled" : ""}>−</button>
        <div class="atributo-valor-box">
          <span class="atributo-valor-final">${formatarMod(finalVal)}</span>
          <span class="atributo-detalhe-bonus">Base ${formatarMod(base)}${bonus > 0 ? ` (+${bonus} raça)` : ""}</span>
        </div>
        <button type="button" class="btn-stepper btn-mais" ${base >= MAX_BASE || restantes <= 0 ? "disabled" : ""}>+</button>
      </div>
    `;

    card.querySelector(".btn-menos").addEventListener("click", () => {
      if (formState.atributosBase[attr.chave] > MIN_BASE) {
        formState.atributosBase[attr.chave]--;
        atualizarUI();
      }
    });
    card.querySelector(".btn-mais").addEventListener("click", () => {
      if (formState.atributosBase[attr.chave] < MAX_BASE && getPontosRestantes() > 0) {
        formState.atributosBase[attr.chave]++;
        atualizarUI();
      }
    });

    container.appendChild(card);
  }
}

function atualizarRodape() {
  const previa = calcularPrevia({
    racaNome: formState.raca,
    classeNome: formState.classe,
    atributosFinais: getAtributosFinais()
  });

  document.getElementById("previa-hp").textContent = previa ? String(previa.hp) : "—";
  document.getElementById("previa-ca").textContent = previa ? String(previa.ca) : "—";
  document.getElementById("previa-passos").textContent = previa ? String(previa.passos) : "—";
  document.getElementById("previa-iniciativa").textContent = previa ? formatarMod(previa.iniciativa) : "—";

  const restantes = getPontosRestantes();
  let aviso = "";
  if (formState.nome.trim().length < 2) aviso = "Digite o nome do personagem (mín. 2 letras).";
  else if (!formState.raca) aviso = "Escolha uma raça.";
  else if (formState.raca === "Humano" && formState.humanoBonus1 === formState.humanoBonus2) aviso = "Escolha dois atributos distintos no traço Humano.";
  else if (!formState.classe) aviso = "Escolha uma classe.";
  else if (restantes > 0) aviso = `Distribua os ${restantes} ponto(s) restante(s) nos atributos.`;

  document.getElementById("aviso-validacao-criacao").textContent = aviso;
  document.getElementById("btn-confirmar-personagem").disabled = Boolean(aviso);
}

function atualizarUI() {
  renderizarRacas();
  renderizarClasses();
  document.getElementById("opcoes-humano").classList.toggle("tela-oculta", formState.raca !== "Humano");
  if (formState.raca === "Humano") popularSelectsHumano();
  renderizarAtributos();
  atualizarRodape();
}

export function resetarTelaCriacao() {
  formState = criarEstadoLimpo();
  document.getElementById("input-nome-personagem").value = "";
  const nomeMundo = appState.salaSnapshot?.sala?.nome_mundo;
  document.getElementById("criacao-subtitulo-sala").textContent = nomeMundo
    ? `Criando personagem para o mundo "${nomeMundo}".`
    : "Defina sua linhagem, vocação e atributos.";
  atualizarUI();
}

export function initCriacao(cbs) {
  callbacks = cbs;

  document.getElementById("input-nome-personagem").addEventListener("input", (e) => {
    formState.nome = e.target.value;
    atualizarRodape();
  });

  document.getElementById("select-humano-bonus-1").addEventListener("change", (e) => {
    formState.humanoBonus1 = e.target.value;
    if (formState.humanoBonus2 === formState.humanoBonus1) {
      const outro = ATRIBUTOS.find((a) => a.chave !== formState.humanoBonus1);
      if (outro) formState.humanoBonus2 = outro.chave;
    }
    atualizarUI();
  });

  document.getElementById("select-humano-bonus-2").addEventListener("change", (e) => {
    formState.humanoBonus2 = e.target.value;
    atualizarUI();
  });

  document.getElementById("select-humano-proficiencia").addEventListener("change", (e) => {
    formState.humanoProficiencia = e.target.value;
    atualizarUI();
  });

  document.getElementById("btn-distribuicao-sugerida").addEventListener("click", () => {
    const classeObj = CLASSES.find((c) => c.nome === formState.classe) || CLASSES[1];
    formState.atributosBase = { ...classeObj.sugestao };
    atualizarUI();
  });

  document.getElementById("btn-resetar-atributos").addEventListener("click", () => {
    formState.atributosBase = { forca: -1, agilidade: -1, resistencia: -1, inteligencia: -1, percepcao: -1, labia: -1 };
    atualizarUI();
  });

  document.getElementById("btn-confirmar-personagem").addEventListener("click", async () => {
    const btn = document.getElementById("btn-confirmar-personagem");
    btn.disabled = true;
    try {
      await api.salvarPersonagem({
        salaId: appState.salaAtualId,
        nome: formState.nome.trim(),
        raca: formState.raca,
        classe: formState.classe,
        atributosBase: formState.atributosBase,
        humanoBonus1: formState.humanoBonus1,
        humanoBonus2: formState.humanoBonus2,
        humanoProficiencia: formState.humanoProficiencia
      });
      toast("Personagem criado e salvo no Supabase!", "sucesso");
      callbacks.voltarParaSala();
    } catch (err) {
      toast(err.message, "erro");
      atualizarRodape();
    }
  });
}
