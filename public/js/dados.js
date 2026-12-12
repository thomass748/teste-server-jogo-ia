export const ATRIBUTOS = [
  { chave: "forca", nome: "Força", sigla: "FOR", uso: "Ataques corpo-a-corpo pesados, atletismo, quebrar objetos." },
  { chave: "agilidade", nome: "Agilidade", sigla: "AGI", uso: "Classe de Armadura (CA), iniciativa, armas à distância/leves, furtividade." },
  { chave: "resistencia", nome: "Resistência", sigla: "RES", uso: "Pontos de Vida Máximos (PV), resistir a veneno/fadiga, Pele Dura." },
  { chave: "inteligencia", nome: "Inteligência", sigla: "INT", uso: "Ataque e dano de magias do Mago, investigação, arcanismo, história." },
  { chave: "percepcao", nome: "Percepção", sigla: "PER", uso: "Notar emboscadas/segredos, intuição, sobrevivência, medicina." },
  { chave: "labia", nome: "Lábia", sigla: "LAB", uso: "Persuasão, blefe/enganação, intimidação, barganha." }
];

export const RACAS = [
  { nome: "Anão", resumoBonus: "RES +1, FOR +1", bonusFixos: { resistencia: 1, forca: 1 }, passos: 5, habilidade: "Vigor Anão: +2 PV máximo permanente." },
  { nome: "Elfo", resumoBonus: "AGI +1, PER +1", bonusFixos: { agilidade: 1, percepcao: 1 }, passos: 7, habilidade: "Passos Ágeis: +1 fixo na rolagem de Iniciativa." },
  { nome: "Humano", resumoBonus: "+1 em 2 atributos à escolha", bonusFixos: {}, passos: 6, habilidade: "Versátil: Escolhe 1 atributo proficiente extra na Criação.", escolheBonus: true },
  { nome: "Meio-Orc", resumoBonus: "FOR +1, RES +1", bonusFixos: { forca: 1, resistencia: 1 }, passos: 6, habilidade: "Resistência Implacável: 1x por descanso, ao cair a 0 PV fica com 1 PV." }
];

export const CLASSES = [
  {
    nome: "Bárbaro", dadoVida: 12, proficientes: ["forca", "resistencia"],
    habilidade: "Fúria (2 usos/descanso) e Pele Dura (CA = 10 + AGI + RES sem armadura).",
    kitResumo: "Machado Grande (1d12), 1 Poção de Cura",
    sugestao: { forca: 3, agilidade: 1, resistencia: 3, inteligencia: -1, percepcao: 1, labia: 0 }
  },
  {
    nome: "Guerreiro", dadoVida: 10, proficientes: ["forca", "resistencia"],
    habilidade: "Retomar o Fôlego (1d10+nível PV) e Treino Marcial (+1 CA permanente).",
    kitResumo: "Espada Longa (1d8), Cota de Malha (CA 16), Escudo (+2), 1 Poção",
    sugestao: { forca: 3, agilidade: 1, resistencia: 2, inteligencia: -1, percepcao: 1, labia: 1 }
  },
  {
    nome: "Ladino", dadoVida: 8, proficientes: ["agilidade", "labia"],
    habilidade: "Ataque Furtivo (+1d6 de dano extra 1x/turno com arma de agilidade).",
    kitResumo: "Adaga (1d4), Arco Curto (1d6), Armadura de Couro (CA 11), 1 Poção",
    sugestao: { forca: -1, agilidade: 3, resistencia: 1, inteligencia: 0, percepcao: 2, labia: 2 }
  },
  {
    nome: "Mago", dadoVida: 6, proficientes: ["inteligencia", "percepcao"],
    habilidade: "Conjuração (2 slots iniciais, atributo Inteligência).",
    kitResumo: "Cajado (1d6), Raio de Fogo, Mísseis Mágicos, Escudo Arcano, 1 Poção",
    sugestao: { forca: -1, agilidade: 2, resistencia: 1, inteligencia: 3, percepcao: 2, labia: 0 }
  }
];

export function calcularPrevia({ racaNome, classeNome, atributosFinais }) {
  const raca = RACAS.find((r) => r.nome === racaNome);
  const classe = CLASSES.find((c) => c.nome === classeNome);
  if (!raca || !classe) return null;

  const hp = Math.max(1, classe.dadoVida + atributosFinais.resistencia + (raca.nome === "Anão" ? 2 : 0));
  let ca = 10 + atributosFinais.agilidade;
  if (classe.nome === "Bárbaro") ca = 10 + atributosFinais.agilidade + atributosFinais.resistencia;
  else if (classe.nome === "Guerreiro") ca = 16 + 2 + 1;
  else if (classe.nome === "Ladino") ca = 11 + atributosFinais.agilidade;

  const passos = raca.passos;
  const iniciativa = atributosFinais.agilidade + (raca.nome === "Elfo" ? 1 : 0);
  return { hp, ca, passos, iniciativa };
}

export function formatarMod(valor) {
  return valor >= 0 ? `+${valor}` : `${valor}`;
}

export function escapeHtml(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
