require('dotenv').config();
const fs = require("node:fs");
const path = require("node:path");
const { GoogleGenAI } = require("@google/genai");

const NOMES_CHAVES_GEMINI = ["GEMINI_API_KEY1", "GEMINI_API_KEY2", "GEMINI_API_KEY3"];

const clientesIA = NOMES_CHAVES_GEMINI
  .map((nome) => {
    const apiKey = (process.env[nome] || "").trim();
    return apiKey ? { nome, ai: new GoogleGenAI({ apiKey }) } : null;
  })
  .filter(Boolean);

if (clientesIA.length === 0 && process.env.GEMINI_API_KEY) {
  clientesIA.push({
    nome: "GEMINI_API_KEY",
    ai: new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY.trim() }),
  });
}

function carregarDadosIniciais() {
  try {
    const raw = fs.readFileSync(path.join(__dirname, "..", "dados.json"), "utf8");
    return JSON.parse(raw);
  } catch (err) {
    console.warn("Não foi possível ler dados.json, usando padrão:", err.message);
    return {
      mundo: {
        tema: "RPG Medieval Fantástico",
        localAtual: "Taverna do Javali Caolho - Vila de Pedra Alta",
      },
      personagem: {
        identidade: {
          nome: "Aldric",
          classe: "Guerreiro",
          raca: "Humano",
          nivel: 1,
          dinheiro: 10,
          hpMaximo: 12,
        },
        combate: {
          hpAtual: 12,
          classeArmadura: 13,
        },
      },
    };
  }
}

const DADOS_INICIAIS = carregarDadosIniciais();

const MENSAGEM_INICIAL = `A chuva castiga as telhas de madeira da Vila de Pedra Alta quando você empurra a porta pesada da **Taverna do Javali Caolho**. Lá dentro, o calor da lareira de pedra contrasta com o vento frio da noite. O ar cheira a ensopado de carne temperado, cerveja escura e fumaça de cachimbo. Um bardo dedilha um alaúde desafinado perto da fogueira, enquanto dois lenhadores conversam em voz baixa em um canto e uma figura encapuzada observa o salão da mesa mais escura, ao fundo.

Você é **Aldric**, um guerreiro humano errante de nível 1. Seu manto está encharcado da estrada, mas sua armadura de couro batido, a espada longa gasta na cintura e a adaga escondida na bota já o tiraram de apuros piores. No bolso, restam apenas **10 moedas de ouro**, um cantil, duas rações de viagem e duas tochas na mochila.

Atrás do balcão de carvalho, o taverneiro **Bram** — um sujeito corpulento de barba grisalha e avental manchado — para de enxugar uma caneca de estanho e encara você por cima dos óculos quebrados:

— *"Noite ruim pra andar na estrada, forasteiro. Vai querer um quarto seco, uma caneca quente ou está atrás de trabalho?"*

Ao mesmo tempo, você percebe um pergaminho pregado no mural de madeira ao lado da porta, com um selo de cera vermelha rasgado pela metade.

**O que você faz?**`;

const DIRETRIZES_MESTRE = `
Você é o Mestre (Dungeon Master) de um RPG de mesa medieval fantástico narrado em Português do Brasil (pt-BR).

CONTEXTO INICIAL DA CAMPANHA:
- Cenário: ${DADOS_INICIAIS.mundo.localAtual}. Uma vila cercada por florestas antigas e ruínas esquecidas.
- Personagem do Jogador:
  - Nome: ${DADOS_INICIAIS.personagem.identidade.nome}
  - Raça/Classe: ${DADOS_INICIAIS.personagem.identidade.raca} ${DADOS_INICIAIS.personagem.identidade.classe} (Nível ${DADOS_INICIAIS.personagem.identidade.nivel})
  - Vida (HP): ${DADOS_INICIAIS.personagem.combate.hpAtual}/${DADOS_INICIAIS.personagem.identidade.hpMaximo} | Classe de Armadura (CA): ${DADOS_INICIAIS.personagem.combate.classeArmadura}
  - Ouro: ${DADOS_INICIAIS.personagem.identidade.dinheiro} moedas de ouro
  - Equipamento: Espada Longa Gasta, Adaga, Armadura de Couro Batido, mochila com cantil, 2 rações de viagem e 2 tochas.
- NPCs presentes na cena inicial:
  - Bram, o taverneiro desconfiado mas justo, que conhece os boatos da região.
  - A figura encapuzada no fundo da taverna (que pode ter uma missão secreta ou ligação com o mural).
  - Lenhadores e o bardo no salão.
  - Um mural com um pergaminho selado em cera vermelha (ex.: desaparecimentos na floresta ou recompensa por goblins/bandidos).

DIRETRIZES OBRIGATÓRIAS DE RESPOSTA:
1. IMERSÃO E CONTINUIDADE: Responda sempre dentro do papel de Mestre de RPG medieval. Mantenha total coerência com tudo o que já aconteceu na conversa, com os itens, ferimentos e moedas de ouro do jogador.
2. REAÇÃO AO JOGADOR: Nunca decida as ações, falas ou pensamentos do personagem Aldric. Apenas descreva as consequências do que o jogador escolheu fazer, as reações dos NPCs e os novos detalhes do ambiente.
3. RITMO E CLAREZA: Escreva respostas envolventes, descritivas e diretas (entre 1 e 3 parágrafos bem estruturados). Use diálogos vivos quando NPCs falarem.
4. DESAFIOS E REGRAS: Se o jogador tentar ações arriscadas (combate, furtividade, persuasão, investigação), narre a tensão e determine um resultado justo considerando o perfil de guerreiro de Aldric (forte e resistente, mas sem magia), ou peça para ele detalhar como age caso haja risco. Se ele gastar ouro ou pegar itens, mencione isso naturalmente na narrativa.
5. FECHAMENTO ABERTO: Termine sempre a resposta devolvendo o controle ao jogador (com uma situação acontecendo ou uma pergunta natural como "Como você reage?" ou "O que você faz agora?").
6. FORMATO: Responda apenas em texto narrativo (pode usar negrito/itálico simples em Markdown para destaque de falas ou nomes). Nunca retorne JSON nem quebre a quarta parede.
`.trim();

function montarHistoricoGemini(historico, novaMensagem) {
  const contents = [
    {
      role: "user",
      parts: [{ text: "Comece a aventura de RPG medieval apresentando o ambiente e o meu personagem." }],
    },
    {
      role: "model",
      parts: [{ text: MENSAGEM_INICIAL }],
    },
  ];

  if (Array.isArray(historico)) {
    for (const item of historico) {
      if (!item || typeof item.texto !== "string") continue;
      const texto = item.texto.trim();
      if (!texto) continue;

      const role = item.autor === "jogador" ? "user" : "model";
      const ultimo = contents[contents.length - 1];

      // Garante alternância estrita entre 'user' e 'model' exigida pela API Gemini
      if (ultimo && ultimo.role === role) {
        ultimo.parts[0].text += `\n\n${texto}`;
      } else {
        contents.push({ role, parts: [{ text: texto }] });
      }
    }
  }

  const msgLimpa = novaMensagem.trim();
  const ultimo = contents[contents.length - 1];
  if (ultimo && ultimo.role === "user") {
    ultimo.parts[0].text += `\n\n${msgLimpa}`;
  } else {
    contents.push({ role: "user", parts: [{ text: msgLimpa }] });
  }

  return contents;
}

async function gerarRespostaMestre(historico, novaMensagem) {
  if (clientesIA.length === 0) {
    throw new Error("Nenhuma chave da API Gemini configurada no ambiente.");
  }

  const contents = montarHistoricoGemini(historico, novaMensagem);
  let ultimoErro = null;

  for (const { nome, ai } of clientesIA) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents,
        config: {
          systemInstruction: DIRETRIZES_MESTRE,
        },
      });

      const resposta = (response.text || "").trim();
      if (!resposta) {
        throw new Error("O Mestre não retornou uma resposta.");
      }
      return resposta;
    } catch (err) {
      ultimoErro = err;
      console.warn(`[Gemini] Falha ao usar ${nome}: ${err.message}`);
    }
  }

  throw ultimoErro;
}

module.exports = {
  DADOS_INICIAIS,
  MENSAGEM_INICIAL,
  DIRETRIZES_MESTRE,
  gerarRespostaMestre,
};
