import crypto from "node:crypto";
import { CHAVES_ATRIBUTOS, CLASSES, RACAS, REGRAS_CRIACAO } from "./dados.js";
import { HttpError } from "./http.js";

const LETRAS_CODIGO = "ABCDEFGHJKLMNPQRSTUVWXYZ";

export function gerarCodigoConvite() {
  let letras = "";
  for (let i = 0; i < 3; i++) {
    letras += LETRAS_CODIGO[crypto.randomInt(0, LETRAS_CODIGO.length)];
  }
  const numero = String(crypto.randomInt(10, 100));
  return `${letras}-${numero}`;
}

export function normalizarCodigoConvite(codigo) {
  if (typeof codigo !== "string") return "";
  return codigo.trim().toUpperCase().replace(/\s+/g, "");
}

export function criarEstadoJogoInicial() {
  return {
    versaoSchema: "2.0",
    mundo: {
      tema: "Fantasia Medieval",
      localAtual: "",
      horario: "",
      fatosAtivos: []
    },
    memoria: {
      resumoHistoria: "",
      ultimasMensagens: []
    },
    estatisticasSessao: {
      turnosJogados: 0,
      inimigosDerrotados: 0
    },
    combateAtivo: null,
    presenca: {},
    ultimaAberturaSessao: 0,
    ultimoInicioPor: null
  };
}

export function calcularStatusDerivados({ raca, classe, nivel = 1, atributos, inventario, condicoes = [] }) {
  const dadosRaca = RACAS[raca];
  const dadosClasse = CLASSES[classe];
  if (!dadosRaca || !dadosClasse) {
    throw new HttpError(400, "Raça ou classe inválida para cálculo de status.");
  }

  const bonusProficiencia = nivel <= 4 ? 2 : 3;

  let hpMaximo = Math.max(1, dadosClasse.dadoVida + atributos.resistencia + (raca === "Anão" ? 2 : 0));
  for (let n = 2; n <= nivel; n++) {
    hpMaximo += Math.max(1, Math.floor(dadosClasse.dadoVida / 2) + 1 + atributos.resistencia);
  }

  const armadura = inventario?.armadura || null;
  let classeArmadura = 10 + atributos.agilidade;
  if (!armadura) {
    classeArmadura = classe === "Bárbaro"
      ? 10 + atributos.agilidade + atributos.resistencia
      : 10 + atributos.agilidade;
  } else if (armadura.tipo === "leve") {
    classeArmadura = armadura.caBase + atributos.agilidade;
  } else if (armadura.tipo === "pesada") {
    classeArmadura = armadura.caBase;
  }

  const armaEquipada = (inventario?.armas || []).find((a) => a.id === inventario?.armaEquipadaId);
  if (Boolean(inventario?.escudo) && !armaEquipada?.duasMaos) {
    classeArmadura += 2;
  }
  if (classe === "Guerreiro") classeArmadura += 1;
  if (Array.isArray(condicoes) && condicoes.includes("escudo_arcano")) classeArmadura += 4;

  const iniciativa = atributos.agilidade + (raca === "Elfo" ? 1 : 0);
  const passosPorTurno = dadosRaca.passosPorTurno;

  return { bonusProficiencia, hpMaximo, classeArmadura, iniciativa, passosPorTurno };
}

export function criarFichaPersonagem(entrada) {
  const nome = typeof entrada?.nome === "string" ? entrada.nome.trim() : "";
  const raca = entrada?.raca;
  const classe = entrada?.classe;
  const atributosBase = entrada?.atributosBase;

  if (nome.length < 2 || nome.length > 40) {
    throw new HttpError(400, "O nome do personagem deve ter entre 2 e 40 caracteres.");
  }
  const dadosRaca = RACAS[raca];
  if (!dadosRaca) throw new HttpError(400, "Raça inválida.");
  const dadosClasse = CLASSES[classe];
  if (!dadosClasse) throw new HttpError(400, "Classe inválida.");
  if (!atributosBase || typeof atributosBase !== "object") {
    throw new HttpError(400, "Distribuição de atributos ausente.");
  }

  let pontosGastos = 0;
  const atributosFinais = {};

  for (const chave of CHAVES_ATRIBUTOS) {
    const valor = atributosBase[chave];
    if (!Number.isInteger(valor)) {
      throw new HttpError(400, `Valor inválido para o atributo ${chave}.`);
    }
    if (valor < REGRAS_CRIACAO.ATRIBUTO_MIN_CRIACAO || valor > REGRAS_CRIACAO.ATRIBUTO_MAX_CRIACAO) {
      throw new HttpError(400, `O atributo ${chave} deve ficar entre -1 e +3 antes dos bônus raciais.`);
    }
    pontosGastos += valor - REGRAS_CRIACAO.ATRIBUTO_BASE_INICIAL;
    atributosFinais[chave] = valor;
  }

  if (pontosGastos !== REGRAS_CRIACAO.PONTOS_INICIAIS) {
    const restantes = REGRAS_CRIACAO.PONTOS_INICIAIS - pontosGastos;
    throw new HttpError(
      400,
      restantes > 0
        ? `Você ainda precisa distribuir ${restantes} ponto(s) de atributo.`
        : `Você gastou ${Math.abs(restantes)} ponto(s) acima do limite de 13.`
    );
  }

  const proficientes = [...dadosClasse.proficientes];

  if (raca === "Humano") {
    const { humanoBonus1, humanoBonus2, humanoProficiencia } = entrada;
    if (!CHAVES_ATRIBUTOS.includes(humanoBonus1) || !CHAVES_ATRIBUTOS.includes(humanoBonus2)) {
      throw new HttpError(400, "Escolha os dois atributos de bônus (+1) do Humano.");
    }
    if (humanoBonus1 === humanoBonus2) {
      throw new HttpError(400, "Os dois bônus (+1) do Humano devem ser em atributos distintos.");
    }
    if (!CHAVES_ATRIBUTOS.includes(humanoProficiencia)) {
      throw new HttpError(400, "Escolha o atributo de proficiência extra do Humano.");
    }
    atributosFinais[humanoBonus1] = Math.min(REGRAS_CRIACAO.ATRIBUTO_TETO_ABSOLUTO, atributosFinais[humanoBonus1] + 1);
    atributosFinais[humanoBonus2] = Math.min(REGRAS_CRIACAO.ATRIBUTO_TETO_ABSOLUTO, atributosFinais[humanoBonus2] + 1);
    if (!proficientes.includes(humanoProficiencia)) proficientes.push(humanoProficiencia);
  } else {
    for (const [chave, bonus] of Object.entries(dadosRaca.bonusFixos)) {
      atributosFinais[chave] = Math.min(REGRAS_CRIACAO.ATRIBUTO_TETO_ABSOLUTO, atributosFinais[chave] + bonus);
    }
  }

  const kit = dadosClasse.criarKitInicial();
  const inventario = {
    armas: kit.armas,
    armaEquipadaId: kit.armaEquipadaId,
    armadura: kit.armadura,
    escudo: kit.escudo,
    mochila: kit.mochila
  };

  const derivados = calcularStatusDerivados({ raca, classe, nivel: 1, atributos: atributosFinais, inventario, condicoes: [] });

  return {
    identidade: { nome, raca, classe },
    nivel: 1,
    xp: 0,
    xpProximoNivel: REGRAS_CRIACAO.XP_NIVEL_2,
    dinheiro: REGRAS_CRIACAO.DINHEIRO_INICIAL,
    bonusProficiencia: derivados.bonusProficiencia,
    hpMaximo: derivados.hpMaximo,
    atributos: atributosFinais,
    proficientes,
    combate: {
      hpAtual: derivados.hpMaximo,
      classeArmadura: derivados.classeArmadura,
      iniciativa: derivados.iniciativa,
      passosPorTurno: derivados.passosPorTurno,
      condicoes: [],
      recursosClasse: {
        ...dadosClasse.recursosIniciais,
        resistenciaImplacavelDisponivel: dadosRaca.resistenciaImplacavel
      }
    },
    inventario,
    habilidades: {
      raca: dadosRaca.habilidade,
      classe: dadosClasse.habilidade,
      magias: kit.magias
    }
  };
}
