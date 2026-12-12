export const ATRIBUTOS = [
  { chave: "forca", nome: "Força", sigla: "FOR", uso: "Ataques corpo-a-corpo pesados, atletismo, quebrar objetos." },
  { chave: "agilidade", nome: "Agilidade", sigla: "AGI", uso: "Classe de Armadura (CA), iniciativa, armas à distância/leves, furtividade, acrobacia." },
  { chave: "resistencia", nome: "Resistência", sigla: "RES", uso: "Pontos de Vida Máximos (PV), resistir a veneno/fadiga, Pele Dura do Bárbaro." },
  { chave: "inteligencia", nome: "Inteligência", sigla: "INT", uso: "Ataque e dano de magias do Mago, investigação, arcanismo, história." },
  { chave: "percepcao", nome: "Percepção", sigla: "PER", uso: "Notar emboscadas/segredos, intuição, sobrevivência, medicina." },
  { chave: "labia", nome: "Lábia", sigla: "LAB", uso: "Persuasão, blefe/enganação, intimidação, barganha." }
];

export const CHAVES_ATRIBUTOS = ATRIBUTOS.map((a) => a.chave);

export const REGRAS_CRIACAO = {
  ATRIBUTO_BASE_INICIAL: -1,
  ATRIBUTO_MIN_CRIACAO: -1,
  ATRIBUTO_MAX_CRIACAO: 3,
  ATRIBUTO_TETO_ABSOLUTO: 5,
  PONTOS_INICIAIS: 13,
  DINHEIRO_INICIAL: 10,
  XP_NIVEL_2: 300,
  BONUS_PROFICIENCIA_NV1: 2,
  MAX_JOGADORES_SALA: 3,
  PRESENCA_TIMEOUT_MS: 6500
};

export const RACAS = {
  "Anão": {
    nome: "Anão",
    bonusFixos: { resistencia: 1, forca: 1 },
    passosPorTurno: 5,
    habilidade: "Vigor Anão: +2 PV máximo permanente.",
    bonusPvFixo: 2,
    bonusIniciativa: 0,
    resistenciaImplacavel: false,
    escolheBonus: false
  },
  "Elfo": {
    nome: "Elfo",
    bonusFixos: { agilidade: 1, percepcao: 1 },
    passosPorTurno: 7,
    habilidade: "Passos Ágeis: +1 fixo na rolagem de Iniciativa.",
    bonusPvFixo: 0,
    bonusIniciativa: 1,
    resistenciaImplacavel: false,
    escolheBonus: false
  },
  "Humano": {
    nome: "Humano",
    bonusFixos: {},
    passosPorTurno: 6,
    habilidade: "Versátil: +1 em 2 atributos distintos e 1 atributo proficiente extra na Criação.",
    bonusPvFixo: 0,
    bonusIniciativa: 0,
    resistenciaImplacavel: false,
    escolheBonus: true
  },
  "Meio-Orc": {
    nome: "Meio-Orc",
    bonusFixos: { forca: 1, resistencia: 1 },
    passosPorTurno: 6,
    habilidade: "Resistência Implacável: 1x por descanso, ao cair para 0 PV, fica com 1 PV.",
    bonusPvFixo: 0,
    bonusIniciativa: 0,
    resistenciaImplacavel: true,
    escolheBonus: false
  }
};

function criarPocaoCura() {
  return {
    id: "pocao_cura",
    nome: "Poção de Cura",
    categoria: "consumivel",
    quantidade: 1,
    usavelEmCombate: true,
    efeito: { tipo: "cura", dado: "2d4+2" }
  };
}

export const CLASSES = {
  "Bárbaro": {
    nome: "Bárbaro",
    dadoVida: 12,
    proficientes: ["forca", "resistencia"],
    habilidade: "Fúria (ação livre; 2 usos/descanso; dura 3 turnos: +2 dano corpo-a-corpo e metade do dano recebido); Pele Dura (CA = 10 + AGI + RES sem armadura).",
    recursosIniciais: { furiaRestante: 2, furiaMax: 2, retomarFolegoRestante: 0, retomarFolegoMax: 0, slotsMagia: 0, slotsMagiaMax: 0 },
    criarKitInicial: () => ({
      armas: [{ id: "machado_grande", nome: "Machado Grande", tipo: "corpo_a_corpo", atributo: "forca", dadoDano: "1d12", alcance: 1, duasMaos: true }],
      armaEquipadaId: "machado_grande",
      armadura: null,
      escudo: false,
      mochila: [criarPocaoCura()],
      magias: []
    })
  },
  "Guerreiro": {
    nome: "Guerreiro",
    dadoVida: 10,
    proficientes: ["forca", "resistencia"],
    habilidade: "Retomar o Fôlego (ação livre; 1 uso/descanso: cura 1d10 + nível PV); Treino Marcial (+1 CA permanente).",
    recursosIniciais: { furiaRestante: 0, furiaMax: 0, retomarFolegoRestante: 1, retomarFolegoMax: 1, slotsMagia: 0, slotsMagiaMax: 0 },
    criarKitInicial: () => ({
      armas: [{ id: "espada_longa", nome: "Espada Longa", tipo: "corpo_a_corpo", atributo: "forca", dadoDano: "1d8", alcance: 1, duasMaos: false }],
      armaEquipadaId: "espada_longa",
      armadura: { id: "cota_malha", nome: "Cota de Malha", tipo: "pesada", caBase: 16 },
      escudo: true,
      mochila: [criarPocaoCura()],
      magias: []
    })
  },
  "Ladino": {
    nome: "Ladino",
    dadoVida: 8,
    proficientes: ["agilidade", "labia"],
    habilidade: "Ataque Furtivo (Passiva, 1x/turno com arma de agilidade: +1d6 dano extra com Vantagem, no 1º turno de combate ou contra alvo com condição debilitante).",
    recursosIniciais: { furiaRestante: 0, furiaMax: 0, retomarFolegoRestante: 0, retomarFolegoMax: 0, slotsMagia: 0, slotsMagiaMax: 0 },
    criarKitInicial: () => ({
      armas: [
        { id: "adaga", nome: "Adaga", tipo: "corpo_a_corpo", atributo: "agilidade", dadoDano: "1d4", alcance: 1, duasMaos: false },
        { id: "arco_curto", nome: "Arco Curto", tipo: "distancia", atributo: "agilidade", dadoDano: "1d6", alcance: 8, duasMaos: true }
      ],
      armaEquipadaId: "adaga",
      armadura: { id: "armadura_couro", nome: "Armadura de Couro", tipo: "leve", caBase: 11 },
      escudo: false,
      mochila: [criarPocaoCura()],
      magias: []
    })
  },
  "Mago": {
    nome: "Mago",
    dadoVida: 6,
    proficientes: ["inteligencia", "percepcao"],
    habilidade: "Conjuração (usa slots de magia; inicia com 2 slots; atributo Inteligência).",
    recursosIniciais: { furiaRestante: 0, furiaMax: 0, retomarFolegoRestante: 0, retomarFolegoMax: 0, slotsMagia: 2, slotsMagiaMax: 2 },
    criarKitInicial: () => ({
      armas: [{ id: "cajado", nome: "Cajado", tipo: "corpo_a_corpo", atributo: "forca", dadoDano: "1d6", alcance: 1, duasMaos: false }],
      armaEquipadaId: "cajado",
      armadura: null,
      escudo: false,
      mochila: [criarPocaoCura()],
      magias: [
        { id: "raio_de_fogo", nome: "Raio de Fogo", custoSlot: 0, acaoLivre: false, alcance: 12, tipoResolucao: "ataque_magico", dadoEfeito: "1d10" },
        { id: "misseis_magicos", nome: "Mísseis Mágicos", custoSlot: 1, acaoLivre: false, alcance: 12, tipoResolucao: "acerto_automatico", dadoEfeito: "3d4+3" },
        { id: "escudo_arcano", nome: "Escudo Arcano", custoSlot: 1, acaoLivre: true, alcance: 0, tipoResolucao: "buff_proprio", dadoEfeito: "escudo_arcano" }
      ]
    })
  }
};
