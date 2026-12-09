// ============================================================================
// MOTOR DE CONEXÕES D&D 5E (SIMPLIFICADO)
// ============================================================================

// Tabela oficial de Avanço de Personagem (Cap. 1, p. 15)
const TABELA_AVANCO = [
  { nivel: 1, xpMin: 0, prof: 2 },
  { nivel: 2, xpMin: 300, prof: 2 },
  { nivel: 3, xpMin: 900, prof: 2 },
  { nivel: 4, xpMin: 2700, prof: 2 },
  { nivel: 5, xpMin: 6500, prof: 3 },
  { nivel: 6, xpMin: 14000, prof: 3 },
  { nivel: 7, xpMin: 23000, prof: 3 },
  { nivel: 8, xpMin: 34000, prof: 3 },
  { nivel: 9, xpMin: 48000, prof: 4 },
  { nivel: 10, xpMin: 64000, prof: 4 },
  { nivel: 11, xpMin: 85000, prof: 4 },
  { nivel: 12, xpMin: 100000, prof: 4 },
  { nivel: 13, xpMin: 120000, prof: 5 },
  { nivel: 14, xpMin: 140000, prof: 5 },
  { nivel: 15, xpMin: 165000, prof: 5 },
  { nivel: 16, xpMin: 195000, prof: 5 },
  { nivel: 17, xpMin: 225000, prof: 6 },
  { nivel: 18, xpMin: 265000, prof: 6 },
  { nivel: 19, xpMin: 305000, prof: 6 },
  { nivel: 20, xpMin: 355000, prof: 6 }
];

// Dados oficiais das Raças e Sub-raças (Cap. 1 e 2)
const REGRAS_RACAS = {
  anao: {
    bonus: { resistencia: 2 },
    deslocamento: 7.5,
    ignoraPenalidadeArmaduraPesada: true,
    tracos: ["Visão no Escuro (18m)", "Resiliência Anã (vantagem/resistência a veneno)", "Especialização em Rochas"],
    subRacas: {
      colina: {
        bonus: { percepcao: 1 },
        hpExtraPorNivel: 1,
        tracos: ["Tenacidade Anã (+1 HP por nível)"]
      },
      montanha: {
        bonus: { forca: 2 },
        tracos: ["Treinamento Anão com Armaduras (leves e médias)"]
      }
    }
  },
  elfo: {
    bonus: { agilidade: 2 },
    deslocamento: 9,
    tracos: ["Visão no Escuro (18m)", "Sentidos Aguçados", "Ancestral Feérico", "Transe (4h)"],
    subRacas: {
      alto: {
        bonus: { inteligencia: 1 },
        tracos: ["Treinamento Élfico com Armas", "Truque de Mago"]
      },
      floresta: {
        bonus: { percepcao: 1 },
        deslocamento: 10.5,
        tracos: ["Treinamento Élfico com Armas", "Pés Ligeiros", "Máscara da Natureza"]
      },
      drow: {
        bonus: { labia: 1 },
        tracos: ["Visão no Escuro Superior (36m)", "Sensibilidade à Luz Solar", "Magia Drow"]
      }
    }
  },
  halfling: {
    bonus: { agilidade: 2 },
    deslocamento: 7.5,
    tracos: ["Sortudo (rerolar 1 natural)", "Bravura (vantagem contra medo)", "Agilidade Halfling"],
    subRacas: {
      "pes-leves": {
        bonus: { labia: 1 },
        tracos: ["Furtividade Natural"]
      },
      robusto: {
        bonus: { resistencia: 1 },
        tracos: ["Resiliência dos Robustos (vantagem/resistência a veneno)"]
      }
    }
  },
  humano: {
    bonus: { forca: 1, resistencia: 1, agilidade: 1, inteligencia: 1, labia: 1, percepcao: 1 },
    deslocamento: 9,
    tracos: ["Versatilidade Humana (+1 em todos os atributos)"]
  },
  draconato: {
    bonus: { forca: 2, labia: 1 },
    deslocamento: 9,
    tracos: ["Ancestral Dracônico", "Ataque de Sopro", "Resistência a Dano"]
  },
  gnomo: {
    bonus: { inteligencia: 2 },
    deslocamento: 7.5,
    tracos: ["Visão no Escuro (18m)", "Esperteza Gnômica"],
    subRacas: {
      floresta: { bonus: { agilidade: 1 }, tracos: ["Ilusionista Nato", "Falar com Bestas Pequenas"] },
      rochas: { bonus: { resistencia: 1 }, tracos: ["Conhecimento de Artífice", "Engenhoqueiro"] }
    }
  },
  "meio-elfo": {
    bonus: { labia: 2 }, // +1 em dois outros atributos à escolha na criação
    deslocamento: 9,
    tracos: ["Visão no Escuro (18m)", "Ancestral Feérico", "Versatilidade em Perícia"]
  },
  "meio-orc": {
    bonus: { forca: 2, resistencia: 1 },
    deslocamento: 9,
    tracos: ["Visão no Escuro (18m)", "Resistência Implacável", "Ataques Selvagens"]
  },
  tiefling: {
    bonus: { labia: 2, inteligencia: 1 },
    deslocamento: 9,
    tracos: ["Visão no Escuro (18m)", "Resistência Infernal (fogo)", "Legado Infernal"]
  }
};

// Dados oficiais das Classes (Dado de Vida, Atributo de Conjuração e Defesas)
const REGRAS_CLASSES = {
  barbaro:     { dadoVida: 12, conjuracao: null,           defesaSemArmadura: "resistencia" },
  bardo:       { dadoVida: 8,  conjuracao: "labia",        defesaSemArmadura: null },
  bruxo:       { dadoVida: 8,  conjuracao: "labia",        defesaSemArmadura: null },
  clerigo:     { dadoVida: 8,  conjuracao: "percepcao",    defesaSemArmadura: null },
  druida:      { dadoVida: 8,  conjuracao: "percepcao",    defesaSemArmadura: null },
  feiticeiro:  { dadoVida: 6,  conjuracao: "labia",        defesaSemArmadura: null },
  guerreiro:   { dadoVida: 10, conjuracao: null,           defesaSemArmadura: null },
  ladino:      { dadoVida: 8,  conjuracao: null,           defesaSemArmadura: null },
  mago:        { dadoVida: 6,  conjuracao: "inteligencia", defesaSemArmadura: null },
  monge:       { dadoVida: 8,  conjuracao: null,           defesaSemArmadura: "percepcao" },
  paladino:    { dadoVida: 10, conjuracao: "labia",        defesaSemArmadura: null },
  patrulheiro: { dadoVida: 10, conjuracao: "percepcao",    defesaSemArmadura: null }
};

// ============================================================================
// FUNÇÕES BASE (MODIFICADORES E NORMALIZAÇÃO)
// ============================================================================

function normalizarTexto(texto) {
  return (texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

// Regra oficial: (valor - 10) / 2 arredondado para baixo (Cap. 1, p. 13)
function calcularModificador(valor) {
  return Math.floor((valor - 10) / 2);
}

function obterTodosModificadores(atributos) {
  return {
    forca: calcularModificador(atributos.forca),
    resistencia: calcularModificador(atributos.resistencia),
    agilidade: calcularModificador(atributos.agilidade),
    inteligencia: calcularModificador(atributos.inteligencia),
    labia: calcularModificador(atributos.labia),
    percepcao: calcularModificador(atributos.percepcao)
  };
}

// ============================================================================
// 1. CRIAÇÃO INICIAL (CHAME APENAS UMA VEZ AO CRIAR O PERSONAGEM)
// ============================================================================

function aplicarRacaInicial(estado) {
  const { identidade, atributos, habilidades } = estado.personagem;
  const racaKey = normalizarTexto(identidade.raca);
  const subRacaKey = normalizarTexto(identidade.subRaca);
  const dadosRaca = REGRAS_RACAS[racaKey];

  if (!dadosRaca) return estado;

  // Aplica bônus de atributos da raça (respeitando o teto oficial de 20)
  for (const [attr, bonus] of Object.entries(dadosRaca.bonus || {})) {
    atributos[attr] = Math.min(20, atributos[attr] + bonus);
  }

  // Adiciona traços raciais sem duplicar
  const tracos = new Set([...habilidades.raca, ...(dadosRaca.tracos || [])]);

  // Aplica sub-raça, se existir
  const dadosSub = dadosRaca.subRacas?.[subRacaKey];
  if (dadosSub) {
    for (const [attr, bonus] of Object.entries(dadosSub.bonus || {})) {
      atributos[attr] = Math.min(20, atributos[attr] + bonus);
    }
    (dadosSub.tracos || []).forEach((t) => tracos.add(t));
  }

  habilidades.raca = Array.from(tracos);

  // Sincroniza todos os status derivados e enche o HP inicial
  atualizarConexoes(estado);
  estado.personagem.combate.hpAtual = estado.personagem.identidade.hpMaximo;

  return estado;
}

// ============================================================================
// 2. SINCRONIZAÇÃO PRINCIPAL (CHAME SEMPRE QUE XP, ITENS OU ATRIBUTOS MUDAREM)
// ============================================================================

function atualizarConexoes(estado) {
  const p = estado.personagem;
  const mods = obterTodosModificadores(p.atributos);
  const racaKey = normalizarTexto(p.identidade.raca);
  const subRacaKey = normalizarTexto(p.identidade.subRaca);
  const classeKey = normalizarTexto(p.identidade.classe);

  const dadosRaca = REGRAS_RACAS[racaKey] || {};
  const dadosSub = dadosRaca.subRacas?.[subRacaKey] || {};
  const dadosClasse = REGRAS_CLASSES[classeKey] || { dadoVida: 8, conjuracao: null };

  // --- CONEXÃO 1: XP -> Nível e Bônus de Proficiência ---
  let avancoAtual = TABELA_AVANCO[0];
  for (const faixa of TABELA_AVANCO) {
    if (p.identidade.xp >= faixa.xpMin) avancoAtual = faixa;
  }
  p.identidade.nivel = avancoAtual.nivel;
  p.identidade.bonusProficiencia = avancoAtual.prof;

  // --- CONEXÃO 2: Classe + Nível + Resistência + Sub-raça -> HP Máximo ---
  // Nível 1: máximo do Dado de Vida + mod Resistência
  // Níveis 2+: valor fixo médio arredondado para cima (dado/2 + 1) + mod Resistência
  // O cálculo direto por nível já garante o aumento retroativo se Resistência subir
  const dado = dadosClasse.dadoVida;
  const ganhoNivel1 = Math.max(1, dado + mods.resistencia);
  const ganhoPorNivelExtra = Math.max(1, (dado / 2 + 1) + mods.resistencia);
  const bonusSubRacaHp = (dadosSub.hpExtraPorNivel || 0) * p.identidade.nivel;

  p.identidade.hpMaximo =
    ganhoNivel1 + (p.identidade.nivel - 1) * ganhoPorNivelExtra + bonusSubRacaHp;

  // Impede que o HP atual fique acima do máximo
  if (p.combate.hpAtual > p.identidade.hpMaximo) {
    p.combate.hpAtual = p.identidade.hpMaximo;
  }

  // --- CONEXÃO 3: Agilidade + Armadura + Escudo + Classe -> Classe de Armadura ---
  const armadura = p.inventario.armadura;
  let ca = 10 + mods.agilidade; // Padrão sem armadura

  if (!armadura) {
    // Exceção de classe: Defesa sem Armadura (Bárbaro ou Monge sem escudo)
    if (dadosClasse.defesaSemArmadura === "resistencia") {
      ca = 10 + mods.agilidade + mods.resistencia;
    } else if (dadosClasse.defesaSemArmadura === "percepcao" && !p.inventario.escudo) {
      ca = 10 + mods.agilidade + mods.percepcao;
    }
  } else {
    const cat = normalizarTexto(armadura.categoria);
    if (cat === "leve") {
      ca = armadura.caBase + mods.agilidade;
    } else if (cat === "media") {
      ca = armadura.caBase + Math.min(mods.agilidade, 2); // Máximo +2 de Destreza
    } else if (cat === "pesada") {
      ca = armadura.caBase; // Não soma Destreza
    }
  }

  if (p.inventario.escudo) {
    ca += 2;
  }
  p.combate.classeArmadura = ca;

  // --- CONEXÃO 4: Agilidade -> Iniciativa ---
  p.combate.iniciativa = mods.agilidade;

  // --- CONEXÃO 5: Raça + Armadura Pesada -> Deslocamento ---
  let deslocamento = dadosSub.deslocamento || dadosRaca.deslocamento || 9;
  if (
    armadura &&
    normalizarTexto(armadura.categoria) === "pesada" &&
    armadura.forcaMinima &&
    p.atributos.forca < armadura.forcaMinima &&
    !dadosRaca.ignoraPenalidadeArmaduraPesada // Regra específica dos Anões vence a geral
  ) {
    deslocamento = Math.max(0, deslocamento - 3);
  }
  p.combate.deslocamento = deslocamento;

  // --- CONEXÃO 6: Força + Inventário -> Capacidade de Carga (7,5 kg por ponto de Força) ---
  p.inventario.pesoMaximo = p.atributos.forca * 7.5;

  const pesoArmas = p.inventario.armas.reduce((acc, a) => acc + (a.peso || 0), 0);
  const pesoArmadura = armadura ? (armadura.peso || 0) : 0;
  const pesoEscudo = p.inventario.escudo ? 3 : 0; // Escudo padrão pesa 3 kg no livro
  const pesoMochila = p.inventario.mochila.reduce(
    (acc, item) => acc + (item.peso || 0) * (item.quantidade || 1),
    0
  );
  p.inventario.pesoAtual = Number((pesoArmas + pesoArmadura + pesoEscudo + pesoMochila).toFixed(2));

  return estado;
}

// ============================================================================
// 3. CONEXÕES DE COMBATE E MAGIA (CÁLCULOS SOB DEMANDA)
// ============================================================================

// Calcula bônus de ataque e dano de uma arma equipada (Cap. 1, p. 14-15)
function calcularEstatisticasArma(estado, arma) {
  const p = estado.personagem;
  const mods = obterTodosModificadores(p.atributos);
  const props = (arma.propriedades || []).map(normalizarTexto);
  const tipo = normalizarTexto(arma.tipo);

  let modUsado = mods.forca; // Padrão corpo-a-corpo

  if (props.includes("acuidade")) {
    modUsado = Math.max(mods.forca, mods.agilidade); // Escolhe o maior entre Força e Agilidade
  } else if (tipo === "distancia" && !props.includes("arremesso")) {
    modUsado = mods.agilidade;
  }

  const prof = arma.proficiente ? p.identidade.bonusProficiencia : 0;
  const bonusAtaque = modUsado + prof;

  return {
    nome: arma.nome,
    bonusAtaque,
    dano: `${arma.dadoDano}${modUsado >= 0 ? `+${modUsado}` : modUsado}`
  };
}

// Calcula CD de Resistência e Ataque de Magia da classe conjuradora
function calcularEstatisticasMagia(estado) {
  const p = estado.personagem;
  const classeKey = normalizarTexto(p.identidade.classe);
  const attrMagia = REGRAS_CLASSES[classeKey]?.conjuracao;

  if (!attrMagia) return null;

  const modMagia = calcularModificador(p.atributos[attrMagia]);
  return {
    atributoChave: attrMagia,
    cdResistencia: 8 + p.identidade.bonusProficiencia + modMagia,
    bonusAtaqueMagia: p.identidade.bonusProficiencia + modMagia
  };
}

// Rolagem de d20 com suporte a Vantagem, Desvantagem e traço Sortudo dos Halflings
function rolarD20(estado, atributo, { proficiente = false, vantagem = false, desvantagem = false } = {}) {
  const p = estado.personagem;
  const ehHalfling = normalizarTexto(p.identidade.raca) === "halfling";

  const jogar = () => {
    let dado = Math.floor(Math.random() * 20) + 1;
    if (dado === 1 && ehHalfling) {
      dado = Math.floor(Math.random() * 20) + 1; // Traço Sortudo
    }
    return dado;
  };

  let resultadoDado = jogar();
  // Se tiver vantagem e desvantagem ao mesmo tempo, elas se anulam (regra oficial)
  if (vantagem && !desvantagem) {
    resultadoDado = Math.max(resultadoDado, jogar());
  } else if (desvantagem && !vantagem) {
    resultadoDado = Math.min(resultadoDado, jogar());
  }

  const mod = calcularModificador(p.atributos[atributo]);
  const prof = proficiente ? p.identidade.bonusProficiencia : 0;

  return {
    dado: resultadoDado,
    modificador: mod,
    proficiencia: prof,
    total: resultadoDado + mod + prof
  };
}