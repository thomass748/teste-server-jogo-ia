import { api, getToken, setToken } from "./api.js";
import { appState, mostrarTela, toast } from "./state.js";
import { iniciarPollingSala, pararPolling } from "./polling.js";
import { initLogin } from "./login.js";
import { carregarLobby, initLobby } from "./lobby.js";
import { initSala, renderizarSalaCriacao } from "./sala.js";
import { initCriacao, resetarTelaCriacao } from "./criacao.js";
import { initEsperaMundo, renderizarEsperaMundo } from "./espera-mundo.js";
import { initJogo, renderizarJogo, resetarJogoUI } from "./jogo.js";

async function sairPresencaAtual() {
  pararPolling();
  if (appState.salaAtualId) {
    const id = appState.salaAtualId;
    await api.sairPresenca(id);
  }
}

async function irParaLobby() {
  await sairPresencaAtual();
  appState.salaAtualId = null;
  appState.salaSnapshot = null;
  appState.ultimaAberturaObservada = null;
  mostrarTela("lobby");
  await carregarLobby();
}

function irParaSalaCriacao(salaId) {
  appState.salaAtualId = salaId;
  mostrarTela("sala");
  iniciarPollingSala({
    salaId,
    telaPresenca: "SALA_CRIACAO",
    onData: renderizarSalaCriacao,
    onError: (err) => toast(err.message, "erro")
  });
}

function irParaCriacaoPersonagem() {
  mostrarTela("criacao");
  resetarTelaCriacao();
  iniciarPollingSala({
    salaId: appState.salaAtualId,
    telaPresenca: "CRIACAO_PERSONAGEM",
    onData: (snap) => {
      appState.salaSnapshot = snap;
      if (snap.sala.fase_atual !== "CRIACAO") irParaJogo(snap.sala.id);
    }
  });
}

function irParaEsperaMundo(salaId) {
  appState.salaAtualId = salaId;
  appState.ultimaAberturaObservada = null;
  mostrarTela("esperaMundo");
  iniciarPollingSala({
    salaId,
    telaPresenca: "ESPERA_MUNDO",
    onData: renderizarEsperaMundo,
    onError: (err) => toast(err.message, "erro")
  });
}

function irParaJogo(salaId) {
  if (appState.salaAtualId !== salaId) {
    resetarJogoUI();
  }
  appState.salaAtualId = salaId;
  mostrarTela("jogo");
  iniciarPollingSala({
    salaId,
    telaPresenca: "JOGO",
    onData: renderizarJogo,
    onError: (err) => toast(err.message, "erro")
  });
}

async function fazerLogout() {
  await sairPresencaAtual();
  setToken(null);
  appState.usuario = null;
  appState.salaAtualId = null;
  appState.salaSnapshot = null;
  mostrarTela("login");
  toast("Você saiu da conta.");
}

async function bootstrap() {
  initLogin({ onAutenticado: irParaLobby });
  initLobby({ abrirSalaCriacao: irParaSalaCriacao, abrirEsperaMundo: irParaEsperaMundo });
  initSala({ abrirCriacaoPersonagem: irParaCriacaoPersonagem, aoMundoCriado: irParaJogo });
  initCriacao({ voltarParaSala: () => irParaSalaCriacao(appState.salaAtualId) });
  initEsperaMundo({ abrirJogo: irParaJogo, abrirEsperaMundo: irParaEsperaMundo, voltarLobby: irParaLobby });
  initJogo({
    forcarAtualizacao: async () => {
      if (!appState.salaAtualId) return;
      const snap = await api.estadoSala({ salaId: appState.salaAtualId, tela: "JOGO" });
      renderizarJogo(snap);
    }
  });

  document.getElementById("btn-header-sair").addEventListener("click", fazerLogout);
  document.getElementById("btn-header-voltar").addEventListener("click", () => {
    if (appState.telaAtual === "criacao") irParaSalaCriacao(appState.salaAtualId);
    else if (appState.telaAtual === "jogo") irParaEsperaMundo(appState.salaAtualId);
    else irParaLobby();
  });

  if (getToken()) {
    try {
      const { usuario } = await api.me();
      appState.usuario = usuario;
      await irParaLobby();
      return;
    } catch {
      setToken(null);
    }
  }
  mostrarTela("login");
}

bootstrap();
