const TOKEN_KEY = "rpg_v2_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(path, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.erro || `Erro HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  registrar: (nome_usuario, senha) => request("/api/auth/registrar", { method: "POST", body: { nome_usuario, senha } }),
  login: (nome_usuario, senha) => request("/api/auth/login", { method: "POST", body: { nome_usuario, senha } }),
  me: () => request("/api/auth/me"),
  minhasSalas: () => request("/api/salas/minhas"),
  criarSala: (nome_mundo) => request("/api/salas/criar", { method: "POST", body: { nome_mundo } }),
  entrarSala: (codigo_convite) => request("/api/salas/entrar", { method: "POST", body: { codigo_convite } }),
  estadoSala: ({ salaId, codigo, tela }) => {
    const qs = new URLSearchParams();
    if (salaId) qs.set("salaId", salaId);
    if (codigo) qs.set("codigo", codigo);
    if (tela) qs.set("tela", tela);
    return request(`/api/salas/estado?${qs.toString()}`);
  },
  salvarPersonagem: (payload) => request("/api/personagem/salvar", { method: "POST", body: payload }),
  criarMundo: (salaId) => request("/api/salas/criar-mundo", { method: "POST", body: { salaId } }),
  continuarMundo: (salaId) => request("/api/salas/continuar-mundo", { method: "POST", body: { salaId } }),
  salvarRascunho: (payload) => request("/api/roleplay/rascunho", { method: "POST", body: payload }),
  sairPresenca: (salaId) => request("/api/salas/sair-presenca", { method: "POST", body: { salaId } }).catch(() => {}),
  enviarAcao: (payload) => request("/api/roleplay/acao", { method: "POST", body: payload }),
  narrarTexto: async (text) => {
    const headers = { "Content-Type": "application/json" };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch("/api/roleplay/narracao", {
      method: "POST",
      headers,
      body: JSON.stringify({ text })
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.erro || `Erro HTTP ${res.status}`);
    }
    return res.blob();
  }
};
