import { api, setToken } from "./api.js";
import { appState, toast } from "./state.js";

let modo = "login";

export function initLogin({ onAutenticado }) {
  const abaLogin = document.getElementById("aba-login");
  const abaReg = document.getElementById("aba-registrar");
  const campoConfirmar = document.getElementById("campo-confirmar-senha");
  const btnSubmit = document.getElementById("btn-auth-submit");
  const erroEl = document.getElementById("auth-erro");
  const form = document.getElementById("form-auth");

  function definirModo(novoModo) {
    modo = novoModo;
    abaLogin.classList.toggle("aba-ativa", modo === "login");
    abaReg.classList.toggle("aba-ativa", modo === "registrar");
    abaLogin.setAttribute("aria-selected", String(modo === "login"));
    abaReg.setAttribute("aria-selected", String(modo === "registrar"));
    campoConfirmar.classList.toggle("tela-oculta", modo === "login");
    btnSubmit.textContent = modo === "login" ? "Entrar no Portal" : "Criar Conta e Entrar";
    erroEl.classList.add("tela-oculta");
  }

  abaLogin.addEventListener("click", () => definirModo("login"));
  abaReg.addEventListener("click", () => definirModo("registrar"));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    erroEl.classList.add("tela-oculta");

    const nomeUsuario = document.getElementById("input-auth-usuario").value.trim();
    const senha = document.getElementById("input-auth-senha").value;
    const confirmar = document.getElementById("input-auth-confirmar").value;

    if (modo === "registrar" && senha !== confirmar) {
      erroEl.textContent = "As senhas informadas não coincidem.";
      erroEl.classList.remove("tela-oculta");
      return;
    }

    btnSubmit.disabled = true;
    try {
      const res = modo === "login"
        ? await api.login(nomeUsuario, senha)
        : await api.registrar(nomeUsuario, senha);

      setToken(res.token);
      appState.usuario = res.usuario;
      form.reset();
      toast(modo === "login" ? `Bem-vindo de volta, ${res.usuario.nome_usuario}!` : "Conta criada com sucesso!", "sucesso");
      onAutenticado();
    } catch (err) {
      erroEl.textContent = err.message;
      erroEl.classList.remove("tela-oculta");
    } finally {
      btnSubmit.disabled = false;
    }
  });
}
