export const appState = {
  usuario: null,
  telaAtual: "login",
  salaAtualId: null,
  salaSnapshot: null,
  ultimaAberturaObservada: null
};

const TELAS = {
  login: { elId: "tela-login", subtitulo: "Acesso do Aventureiro", voltar: null },
  lobby: { elId: "tela-lobby", subtitulo: "Seus Mundos & Salas", voltar: null },
  sala: { elId: "tela-sala", subtitulo: "Sala de Criação", voltar: "← Voltar aos Mundos" },
  criacao: { elId: "tela-criacao", subtitulo: "Forjar Novo Aventureiro", voltar: "← Voltar à Sala" },
  esperaMundo: { elId: "tela-espera-mundo", subtitulo: "Sala de Espera do Mundo", voltar: "← Voltar aos Mundos" },
  jogo: { elId: "tela-jogo", subtitulo: "Mesa de Aventura", voltar: "← Sala de Espera" }
};

export function atualizarHeader() {
  const cfg = TELAS[appState.telaAtual] || TELAS.login;
  document.getElementById("header-subtitulo").textContent = cfg.subtitulo;

  const btnVoltar = document.getElementById("btn-header-voltar");
  if (cfg.voltar) {
    btnVoltar.textContent = cfg.voltar;
    btnVoltar.classList.remove("invisivel");
  } else {
    btnVoltar.classList.add("invisivel");
  }

  const userBox = document.getElementById("header-usuario-box");
  const btnSair = document.getElementById("btn-header-sair");
  if (appState.usuario && appState.telaAtual !== "login") {
    document.getElementById("header-usuario-nome").textContent = appState.usuario.nome_usuario;
    document.getElementById("header-usuario-inicial").textContent = appState.usuario.nome_usuario[0].toUpperCase();
    userBox.classList.remove("invisivel");
    btnSair.classList.remove("invisivel");
  } else {
    userBox.classList.add("invisivel");
    btnSair.classList.add("invisivel");
  }
}

export function mostrarTela(nomeTela) {
  appState.telaAtual = nomeTela;
  for (const [key, cfg] of Object.entries(TELAS)) {
    const el = document.getElementById(cfg.elId);
    if (!el) continue;
    el.classList.toggle("tela-oculta", key !== nomeTela);
  }
  atualizarHeader();
  window.scrollTo({ top: 0, behavior: "instant" });
}

export function toast(mensagem, tipo = "info") {
  const container = document.getElementById("toast-container");
  const div = document.createElement("div");
  div.className = `toast ${tipo === "sucesso" ? "toast-sucesso" : tipo === "erro" ? "toast-erro" : ""}`;
  div.textContent = mensagem;
  container.appendChild(div);
  setTimeout(() => div.remove(), 3600);
}
