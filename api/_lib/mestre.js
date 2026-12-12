import { GoogleGenAI } from "@google/genai";
import { loadEnv } from "./env.js";

loadEnv();

// Opcional: caso não use .env, você pode colar a chave diretamente abaixo:
const LLM_API_KEY_FALLBACK = "";
const MODELO_GEMINI = "gemini-3.5-flash";
const NOMES_CHAVES_GEMINI = ["GEMINI_API_KEY1", "GEMINI_API_KEY2", "GEMINI_API_KEY3", "GEMINI_API_KEY"];

function obterClientesIA() {
  const clientes = [];
  for (const nome of NOMES_CHAVES_GEMINI) {
    const apiKey = (process.env[nome] || "").trim();
    if (apiKey && !apiKey.includes("COLE_SUA_CHAVE")) {
      clientes.push({ nome, ai: new GoogleGenAI({ apiKey }) });
    }
  }
  if (clientes.length === 0 && LLM_API_KEY_FALLBACK && !LLM_API_KEY_FALLBACK.includes("COLE_SUA_CHAVE")) {
    clientes.push({ nome: "LLM_API_KEY_FALLBACK", ai: new GoogleGenAI({ apiKey: LLM_API_KEY_FALLBACK.trim() }) });
  }
  return clientes;
}

function resumirPersonagemParaPrompt(j) {
  const f = j.ficha_personagem;
  if (!f) {
    return `- Jogador ${j.nome_usuario} (sem ficha)`;
  }
  const id = f.identidade || {};
  const comb = f.combate || {};
  const attrs = f.atributos || {};
  const armas = (f.inventario?.armas || []).map((a) => `${a.nome} (${a.dadoDano})`).join(", ") || "Nenhuma";
  const mochila = (f.inventario?.mochila || []).map((m) => `${m.nome} x${m.quantidade || 1}`).join(", ") || "Vazia";
  const magias = (f.habilidades?.magias || []).map((m) => m.nome).join(", ");

  return [
    `- **${id.nome || j.nome_usuario}** (Jogador: ${j.nome_usuario}): ${id.raca || "?"} ${id.classe || "?"}, Nível ${f.nivel || 1}`,
    `  PV: ${comb.hpAtual ?? f.hpMaximo}/${f.hpMaximo} | CA: ${comb.classeArmadura ?? 10} | Ouro: ${f.dinheiro ?? 0} po`,
    `  Atributos: FOR ${attrs.forca ?? 0}, AGI ${attrs.agilidade ?? 0}, RES ${attrs.resistencia ?? 0}, INT ${attrs.inteligencia ?? 0}, PER ${attrs.percepcao ?? 0}, LAB ${attrs.labia ?? 0}`,
    `  Armas: ${armas} | Mochila: ${mochila}${magias ? ` | Magias: ${magias}` : ""}`
  ].join("\n");
}

function montarDiretrizesMestre({ nomeMundo, tema, jogadores }) {
  const listaGrupo = jogadores.map(resumirPersonagemParaPrompt).join("\n");
  const plural = jogadores.length > 1;

  return `
Você é o Mestre (Dungeon Master) de um RPG de mesa medieval fantástico cooperativo online narrado em Português do Brasil (pt-BR).

CONTEXTO DA CAMPANHA:
- Nome do Mundo / Campanha: ${nomeMundo || "Terras Desconhecidas"}
- Tema: ${tema || "Fantasia Medieval"}
- Grupo de Aventureiros (${jogadores.length} ${plural ? "jogadores" : "jogador"}):
${listaGrupo}

DIRETRIZES OBRIGATÓRIAS DE RESPOSTA:
1. IMERSÃO E CONTINUIDADE: Responda sempre dentro do papel de Mestre de RPG medieval. Mantenha total coerência com tudo o que já aconteceu na conversa, com os nomes, raças, classes, itens, ferimentos e moedas de ouro de cada personagem.
2. REAÇÃO AOS JOGADORES: Nunca decida as ações, falas ou pensamentos dos personagens dos jogadores. Apenas descreva as consequências do que eles escolheram fazer, as reações dos NPCs e os novos detalhes do ambiente.
3. RITMO E CLAREZA: Escreva respostas envolventes, descritivas, leves e dinâmicas (entre 2 e 4 parágrafos bem estruturados). Use diálogos vivos quando NPCs falarem.
4. DESAFIOS E REGRAS: Se ${plural ? "os jogadores tentarem" : "o jogador tentar"} ações arriscadas (combate, furtividade, persuasão, investigação), narre a tensão e determine um resultado justo considerando os atributos, raça e classe de cada personagem envolvido.
5. FECHAMENTO ABERTO: Termine sempre devolvendo o controle ${plural ? "aos jogadores" : "ao jogador"} (com uma situação acontecendo ou uma pergunta natural como "${plural ? "O que vocês fazem?" : "O que você faz?"}").
6. FORMATO: Responda apenas em texto narrativo (pode usar **negrito** e *itálico* simples em Markdown para destaque de falas ou nomes). Nunca retorne JSON nem quebre a quarta parede.
`.trim();
}

async function chamarGemini({ systemInstruction, contents }) {
  const clientesIA = obterClientesIA();
  if (clientesIA.length === 0) {
    throw new Error("Nenhuma chave da API Gemini configurada no .env (GEMINI_API_KEY1).");
  }

  let ultimoErro = null;
  for (const { nome, ai } of clientesIA) {
    try {
      const response = await ai.models.generateContent({
        model: MODELO_GEMINI,
        contents,
        config: { systemInstruction }
      });
      const resposta = (response.text || "").trim();
      if (!resposta) {
        throw new Error("O Mestre não retornou uma resposta.");
      }
      return resposta;
    } catch (err) {
      ultimoErro = err;
      console.warn(`[Gemini] Falha ao usar ${nome}:`, err.message);
    }
  }
  throw ultimoErro;
}

export async function gerarAberturaPersonalizada({ nomeMundo, tema, jogadores }) {
  const systemInstruction = montarDiretrizesMestre({ nomeMundo, tema, jogadores });
  const nomes = jogadores.map((j) => j.ficha_personagem?.identidade?.nome || j.nome_usuario).join(", ");

  const promptAbertura = [
    `INÍCIO DA AVENTURA no mundo "${nomeMundo}".`,
    `Crie uma abertura inédita, criativa e personalizada para este grupo específico (${nomes}).`,
    `Escolha livremente o local inicial, o horário/clima, a atmosfera, pelo menos um NPC ou elemento intrigante no ambiente e um gancho imediato que envolva TODOS os personagens do grupo de acordo com suas raças, classes e equipamentos.`,
    `Termine devolvendo o controle para ${jogadores.length > 1 ? "eles" : "ele"} agirem.`
  ].join(" ");

  return chamarGemini({
    systemInstruction,
    contents: [{ role: "user", parts: [{ text: promptAbertura }] }]
  });
}

function montarHistoricoGemini(historico, acoesTexto) {
  const contents = [];

  if (Array.isArray(historico)) {
    for (const item of historico) {
      if (!item || typeof item.conteudo !== "string") continue;
      if (item.tipo === "sistema") continue;
      const texto = item.conteudo.trim();
      if (!texto) continue;

      const role = item.autor === "mestre" ? "model" : "user";
      const textoFormatado = role === "user" && item.autor ? `[${item.autor}]: ${texto}` : texto;
      const ultimo = contents[contents.length - 1];

      if (ultimo && ultimo.role === role) {
        ultimo.parts[0].text += `\n\n${textoFormatado}`;
      } else {
        contents.push({ role, parts: [{ text: textoFormatado }] });
      }
    }
  }

  // Garante que a conversa comece com turno 'user' caso o primeiro item seja a abertura do mestre
  if (contents.length > 0 && contents[0].role === "model") {
    contents.unshift({
      role: "user",
      parts: [{ text: "Comece a aventura apresentando o mundo e nossos personagens." }]
    });
  }

  const ultimo = contents[contents.length - 1];
  if (ultimo && ultimo.role === "user") {
    ultimo.parts[0].text += `\n\n${acoesTexto}`;
  } else {
    contents.push({ role: "user", parts: [{ text: acoesTexto }] });
  }

  return contents;
}

export async function gerarRespostaMestre({ nomeMundo, tema, jogadores, historico, acoesJogadores }) {
  const systemInstruction = montarDiretrizesMestre({ nomeMundo, tema, jogadores });
  const acoesTexto = acoesJogadores
    .map((a) => `[${a.nome}]: ${a.acao}`)
    .join("\n");

  const contents = montarHistoricoGemini(historico, acoesTexto);
  return chamarGemini({ systemInstruction, contents });
}
