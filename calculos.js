// Funções puras: sem DOM, sem armazenamento, sem rede.
// Tudo calcula com precisão total; o arredondamento é só para exibir.
import { CONFIG } from "./config.js";

/* ------------------------------------------------------------------ */
/* Números e formatação                                                */
/* ------------------------------------------------------------------ */

/**
 * Converte texto digitado em número. Aceita vírgula ou ponto como decimal,
 * separador de milhar, "R$" e espaços. Retorna NaN se não for um número.
 *   "1.234,56" → 1234.56   "1234,56" → 1234.56   "1234.56" → 1234.56
 *   "R$ 10,00" → 10        "1.234" → 1234        "abc" → NaN
 */
export function parseValor(entrada) {
  if (typeof entrada === "number") return Number.isFinite(entrada) ? entrada : NaN;
  if (entrada == null) return NaN;
  let s = String(entrada).trim().replace(/R\$/gi, "").replace(/[\s\u00a0]/g, "");
  let negativo = false;
  if (/^\(.*\)$/.test(s)) { negativo = true; s = s.slice(1, -1); } // (1.234,56) estilo contábil
  if (s.startsWith("-")) { negativo = !negativo; s = s.slice(1); }
  if (s === "" || !/^[\d.,]+$/.test(s)) return NaN;

  const ultimaVirgula = s.lastIndexOf(",");
  const ultimoPonto = s.lastIndexOf(".");
  if (ultimaVirgula >= 0 && ultimoPonto >= 0) {
    // O separador que aparece por último é o decimal.
    if (ultimaVirgula > ultimoPonto) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (ultimaVirgula >= 0) {
    const partes = s.split(",");
    if (partes.length > 2) s = partes.join(""); // 1,234,567 → milhar
    else s = s.replace(",", ".");
  } else if (ultimoPonto >= 0) {
    const partes = s.split(".");
    if (partes.length > 2) s = partes.join(""); // 1.234.567 → milhar
    else if (partes[1].length === 3 && partes[0].length >= 1 && partes[0] !== "0") s = partes.join(""); // 1.234 → 1234
  }
  if (!/^\d*\.?\d+$|^\d+\.?$/.test(s)) return NaN;
  const n = Number(s);
  if (!Number.isFinite(n)) return NaN;
  return negativo ? -n : n;
}

/** Arredonda "meio para cima" (0,005 → 0,01), sem erro de ponto flutuante. */
export function arredondar(valor, casas = 2) {
  if (!Number.isFinite(valor)) return NaN;
  const sinal = valor < 0 ? -1 : 1;
  const abs = Math.abs(valor);
  // Notação exponencial evita 1.005 * 100 = 100.49999...
  const r = Math.round(Number(abs.toPrecision(15) + "e" + casas));
  return sinal * Number(r + "e-" + casas) + 0; // + 0 elimina -0
}

function agruparMilhar(inteiro) {
  return inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** 1234.5 → "1.234,50" */
export function formatarNumero(valor, casas = 2) {
  if (!Number.isFinite(valor)) return "—";
  const r = arredondar(valor, casas);
  const negativo = r < 0;
  const [inteiro, decimal] = Math.abs(r).toFixed(casas).split(".");
  return (negativo ? "-" : "") + agruparMilhar(inteiro) + (casas > 0 ? "," + decimal : "");
}

/** 1234.5 → "R$ 1.234,50" */
export function formatarMoeda(valor) {
  if (!Number.isFinite(valor)) return "—";
  const r = arredondar(valor, 2);
  return (r < 0 ? "-R$ " : "R$ ") + formatarNumero(Math.abs(r), 2);
}

/**
 * Fração → percentual. 0.104 → "10,4%"; 0.0925 → "9,25%".
 * Com fixo=true mantém as casas: 0.0028 → "0,28%".
 */
export function formatarPercentual(fracao, { casas = 2, fixo = false } = {}) {
  if (!Number.isFinite(fracao)) return "—";
  let txt = formatarNumero(fracao * 100, casas);
  if (!fixo && txt.includes(",")) txt = txt.replace(/0+$/, "").replace(/,$/, "");
  return txt + "%";
}

/** Valor com sinal explícito: "+ R$ 0,28" / "- R$ 1,00" */
export function formatarMoedaComSinal(valor) {
  if (!Number.isFinite(valor)) return "—";
  const r = arredondar(valor, 2);
  return (r < 0 ? "- " : "+ ") + formatarMoeda(Math.abs(r));
}

/** Percentual com sinal explícito: "+0,28%" */
export function formatarPercentualComSinal(fracao) {
  if (!Number.isFinite(fracao)) return "—";
  const r = arredondar(fracao * 100, 2);
  return (r < 0 ? "-" : "+") + formatarPercentual(Math.abs(r) / 100, { fixo: true });
}

/* ------------------------------------------------------------------ */
/* Tela 1 — Preço novo                                                 */
/* ------------------------------------------------------------------ */

/**
 * @param {number} precoAtual preço com PIS/Cofins embutido
 * @param {"real"|"presumido"} regime
 * @param {object} [opcoes]
 * @param {number} [opcoes.pisCofins] alíquota personalizada (fração, ex.: 0.0925)
 * @param {object} [opcoes.config] configuração (padrão: CONFIG)
 */
export function calcularPrecoNovo(precoAtual, regime = "real", opcoes = {}) {
  const config = opcoes.config || CONFIG;
  const aliqPisCofins = Number.isFinite(opcoes.pisCofins)
    ? opcoes.pisCofins
    : config.pisCofins[regime];
  if (!Number.isFinite(aliqPisCofins)) throw new Error("Regime desconhecido: " + regime);

  // Redução de alíquota do cClassTrib (percentual: 60 = 60%; 100 = alíquota zero).
  const red = (v) => Math.min(100, Math.max(0, Number(v) || 0));
  const reducaoCbs = red(opcoes.reducao && opcoes.reducao.cbs);
  const reducaoIbs = red(opcoes.reducao && opcoes.reducao.ibs);
  const aliqCbs = config.cbs * (1 - reducaoCbs / 100);
  const aliqIbs = config.ibs * (1 - reducaoIbs / 100);

  const liquido = precoAtual * (1 - aliqPisCofins);
  const cbs = liquido * aliqCbs;
  const ibs = liquido * aliqIbs;
  const precoNovo = liquido + cbs + ibs;
  const diferenca = precoNovo - precoAtual;
  const diferencaPct = precoAtual !== 0 ? diferenca / precoAtual : 0;

  return {
    precoAtual, regime, aliqPisCofins,
    aliqCbs, aliqIbs, reducaoCbs, reducaoIbs,
    liquido, cbs, ibs, precoNovo, diferenca, diferencaPct
  };
}

/**
 * Lista de preços colada do Excel: a ÚLTIMA coluna é o preço, as outras
 * formam a descrição (ex.: Código | Produto | Preço). Primeira linha sem
 * número no preço é tratada como cabeçalho.
 */
export function lerListaPrecos(texto) {
  const linhas = String(texto ?? "").replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);
  const itens = [];
  let cabecalhoIgnorado = false;
  let primeira = true;
  linhas.forEach((bruta, i) => {
    if (bruta.trim() === "") return;
    const cel = dividirLinha(bruta).filter((c) => c !== "");
    if (cel.length === 0) return;
    const precoTexto = cel[cel.length - 1];
    const descricao = cel.slice(0, -1).join(" – ");
    const preco = parseValor(precoTexto);
    if (primeira) {
      primeira = false;
      if (!Number.isFinite(preco)) { cabecalhoIgnorado = true; return; }
    }
    const erro = !Number.isFinite(preco) || preco < 0 ? "Preço não é um número" : null;
    itens.push({ linha: i + 1, descricao, precoTexto, preco: erro ? null : preco, erro });
  });
  return { itens, cabecalhoIgnorado };
}

/** Converte todos os preços da lista e resume o aumento. */
export function calcularListaPrecos(itens, regime = "real", opcoes = {}) {
  let somaAtual = 0;
  let somaNovo = 0;
  let qtdErros = 0;
  const detalhes = itens.map((item) => {
    if (item.erro) { qtdErros++; return { ...item, resultado: null }; }
    const resultado = calcularPrecoNovo(item.preco, regime, opcoes);
    somaAtual += item.preco;
    somaNovo += resultado.precoNovo;
    return { ...item, resultado };
  });
  return {
    itens: detalhes,
    qtdValidos: itens.length - qtdErros,
    qtdErros,
    variacaoMedia: somaAtual > 0 ? somaNovo / somaAtual - 1 : 0
  };
}

/** Valor de cada parcela do crédito (precisão total; arredonde só para exibir). */
export function valorParcela(total, parcelas) {
  return parcelas > 0 ? total / parcelas : 0;
}

/* ------------------------------------------------------------------ */
/* Tela 2 — Crédito do estoque                                         */
/* ------------------------------------------------------------------ */

function limparCelula(c) {
  let s = (c ?? "").trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) s = s.slice(1, -1).replace(/""/g, '"');
  return s.trim();
}

/** Divide uma linha por TAB (colado do Excel) ou ";" (CSV), respeitando aspas. */
export function dividirLinha(linha) {
  const sep = linha.includes("\t") ? "\t" : ";";
  const celulas = [];
  let atual = "";
  let dentroAspas = false;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (ch === '"') {
      if (dentroAspas && linha[i + 1] === '"') { atual += '""'; i++; continue; }
      dentroAspas = !dentroAspas;
      atual += ch;
    } else if (ch === sep && !dentroAspas) {
      celulas.push(atual); atual = "";
    } else {
      atual += ch;
    }
  }
  celulas.push(atual);
  return celulas.map(limparCelula);
}

/**
 * Lê a lista colada/enviada. Colunas: Descrição | NCM | Valor total.
 * A primeira linha é ignorada se a 3ª coluna não for número (cabeçalho).
 * @returns {{itens: Array<{linha:number, descricao:string, ncm:string, valorTexto:string, valor:number|null, erro:string|null}>, cabecalhoIgnorado: boolean}}
 */
export function lerListaEstoque(texto) {
  const linhas = String(texto ?? "").replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);
  const itens = [];
  let cabecalhoIgnorado = false;
  let primeira = true;

  linhas.forEach((bruta, i) => {
    if (bruta.trim() === "") return;
    const cel = dividirLinha(bruta);
    if (cel.every((c) => c === "")) return;
    const [descricao = "", ncm = "", valorTexto = ""] = cel;
    const valor = parseValor(valorTexto);

    if (primeira) {
      primeira = false;
      if (!Number.isFinite(valor)) { cabecalhoIgnorado = true; return; }
    }

    let erro = null;
    if (cel.length < 3) erro = "Faltam colunas (esperado: Descrição, NCM, Valor)";
    else if (!Number.isFinite(valor)) erro = "Valor não é um número";

    itens.push({
      linha: i + 1,
      descricao,
      ncm,
      valorTexto,
      valor: erro ? null : valor,
      erro
    });
  });

  return { itens, cabecalhoIgnorado };
}

/**
 * @param {Array<{valor:number|null, erro:string|null}>} itens
 * @param {Set<number>|number[]} marcados índices (posição no array) dos itens com direito
 */
export function calcularCreditoEstoque(itens, marcados, config = CONFIG) {
  const conjunto = marcados instanceof Set ? marcados : new Set(marcados || []);
  const pct = config.creditoEstoque;
  let totalBase = 0;
  let qtdMarcados = 0;
  let qtdErros = 0;

  const detalhes = itens.map((item, i) => {
    const valido = !item.erro && Number.isFinite(item.valor);
    if (!valido) { qtdErros++; return { ...item, marcado: false, credito: null }; }
    const marcado = conjunto.has(i);
    if (marcado) { totalBase += item.valor; qtdMarcados++; }
    return { ...item, marcado, credito: item.valor * pct };
  });

  return {
    percentual: pct,
    totalBase,
    totalCredito: totalBase * pct,
    qtdMarcados,
    qtdValidos: itens.length - qtdErros,
    qtdTotal: itens.length,
    qtdErros,
    itens: detalhes
  };
}

/* ------------------------------------------------------------------ */
/* Tela 3 — Achar o código                                             */
/* ------------------------------------------------------------------ */

/** Minúsculas, sem acento, espaços normalizados. */
export function normalizarTexto(s) {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Texto amigável da redução a partir dos percentuais (0–100). */
export function descreverReducao(pRedIBS, pRedCBS) {
  const ibs = Number(pRedIBS) || 0;
  const cbs = Number(pRedCBS) || 0;
  const fmt = (n) => formatarNumero(n, 2).replace(/,00$/, "").replace(/(,\d)0$/, "$1");
  if (ibs === 100 && cbs === 100) return "Alíquota zero";
  if (ibs === 0 && cbs === 0) return "Sem redução";
  if (ibs === cbs) return `Redução de ${fmt(ibs)}%`;
  return `Redução de ${fmt(ibs)}% no IBS e ${fmt(cbs)}% na CBS`;
}

/**
 * Busca na tabela cClassTrib.
 * - Só números: procura pelo código cClassTrib ou CST (exato primeiro, depois "começa com").
 * - Palavras: todas precisam aparecer na descrição (sem acento, sem maiúsculas).
 */
// Palavras do dia a dia -> trechos que aparecem na descrição oficial do cClassTrib.
// Para ampliar, acrescente uma linha: palavra (sem acento, minúscula) e os trechos.
export const SINONIMOS_BUSCA = {
  remedio: ["medicament"], farmacia: ["medicament"], drogaria: ["medicament"],
  escola: ["educa"], colegio: ["educa"], faculdade: ["educa"], universidade: ["educa"],
  curso: ["educa"], ensino: ["educa"], creche: ["educa"], aula: ["educa"],
  medico: ["saude"], clinica: ["saude"], hospital: ["saude"], consulta: ["saude"],
  dentista: ["saude"], odontologia: ["saude"], exame: ["saude"], laboratorio: ["saude"],
  onibus: ["transporte"], metro: ["transporte"], passagem: ["transporte"], frete: ["transporte"],
  livraria: ["livro"], revista: ["jornal", "periodico"],
  casa: ["imove"], apartamento: ["imove"], terreno: ["imove"], lote: ["imove"],
  aluguel: ["locacao", "imove"], imobiliaria: ["imove"],
  gasolina: ["combust"], diesel: ["combust"], etanol: ["combust"], gas: ["combust"],
  advogado: ["profissoes"], contador: ["profissoes"], engenheiro: ["profissoes"], arquiteto: ["profissoes"],
  pousada: ["hotel"], lanchonete: ["restaurant"], bar: ["restaurant"], viagem: ["turism"],
  luz: ["energia"], eletricidade: ["energia"],
  emprestimo: ["financ"], banco: ["financ"], juros: ["financ"],
  fazenda: ["agropecu", "produtor rural"], rural: ["agropecu", "produtor rural"], agro: ["agropecu"],
  adubo: ["insumo"], semente: ["insumo"], racao: ["insumo"],
  comida: ["aliment"], cesta: ["aliment"], verdura: ["horticola"], fruta: ["horticola"], legume: ["horticola"],
  sabonete: ["higiene"], fralda: ["higiene"], absorvente: ["higiene"],
  protese: ["dispositivo"], ortese: ["dispositivo"], cadeira: ["dispositivo"],
};

function trechosDaPalavra(p) {
  const s = SINONIMOS_BUSCA[p] ?? (p.endsWith("s") ? SINONIMOS_BUSCA[p.slice(0, -1)] : undefined);
  return s ? [p, ...s] : [p];
}

// Consulta à lei (LC 214/2025): por número de artigo ("381", "art. 323-A") ou por palavras.
// Palavras: todas precisam aparecer no artigo (sem acento, sem maiúsculas).
// Ordem: mais ocorrências primeiro; empate, ordem da lei.
// Palavras da busca na lei, com um "radical" simples para achar plural e variações
// (intelectual → intelectuais, profissional → profissionais).
export function termosDaLei(termo) {
  return normalizarTexto(termo).split(" ")
    .filter((p) => p.length >= 2)
    .map((p) => (p.length >= 7 ? p.slice(0, -2) : p));
}

export function buscarNaLei(artigos, termo, limite = 30) {
  const lista = Array.isArray(artigos) ? artigos : [];
  const bruto = String(termo || "").trim();
  if (!bruto) return [];
  const num = bruto.match(/^(?:art(?:igo)?\.?\s*)?(\d+)\s*(?:[º°o])?\s*(?:-\s*([a-z]))?\.?$/i);
  if (num) {
    const alvo = num[1] + (num[2] ? "-" + num[2].toUpperCase() : "");
    return lista.filter((a) => a.n === alvo);
  }
  const palavras = termosDaLei(bruto);
  if (!palavras.length) return [];
  const achados = [];
  lista.forEach((a, i) => {
    const alvo = a._busca ?? normalizarTexto(a.texto + " " + (a.contexto || ""));
    let pontos = 0;
    for (const p of palavras) {
      let k = alvo.indexOf(p);
      if (k < 0) return;
      while (k >= 0) { pontos++; k = alvo.indexOf(p, k + p.length); }
    }
    achados.push({ a, pontos, i });
  });
  return achados
    .sort((x, y) => y.pontos - x.pontos || x.i - y.i)
    .slice(0, limite)
    .map((x) => x.a);
}

// Trecho do artigo em volta da primeira palavra encontrada (para a lista de resultados).
export function trechoDaLei(texto, termo, tamanho = 220) {
  const t = String(texto || "");
  const palavras = termosDaLei(termo);
  // Sem acento e minúsculo, mas com o mesmo tamanho do original (posições batem).
  const semAcento = t.normalize("NFC").split("").map((c) => c.normalize("NFD")[0].toLowerCase()).join("");
  let pos = -1;
  for (const p of palavras) { pos = semAcento.indexOf(p); if (pos >= 0) break; }
  if (pos < 0) return t.length > tamanho ? t.slice(0, tamanho).trimEnd() + "…" : t;
  let ini = Math.max(0, pos - Math.floor(tamanho / 3));
  if (ini > 0) { const espaco = t.indexOf(" ", ini); if (espaco >= 0 && espaco < pos) ini = espaco + 1; }
  const fim = Math.min(t.length, ini + tamanho);
  return (ini > 0 ? "…" : "") + t.slice(ini, fim).trim() + (fim < t.length ? "…" : "");
}

// Anexos da LC 214/2025 (listas com redução): busca por NCM, NBS ou palavras.
// NCM: o item vale se o NCM digitado começa pelo código do item (item mais amplo)
// ou se o código do item começa pelo que foi digitado (busca parcial).
export function buscarNosAnexos(anexos, termo, limite = 30) {
  const bruto = String(termo || "").trim();
  if (!bruto || !Array.isArray(anexos)) return [];
  const resultados = [];
  const ehNbs = /^1\.\d/.test(bruto);
  const digitos = bruto.replace(/[\s.\-/]/g, "");
  if (/^\d{2,9}$/.test(digitos)) {
    const tipo = ehNbs ? "nbs" : "ncm";
    for (const anexo of anexos) {
      for (const item of anexo.itens) {
        if (item.codigos.some((c) => c.excluir && c.tipo === tipo && digitos.startsWith(c.c))) continue;
        let melhor = -1;
        for (const c of item.codigos) {
          if (c.tipo !== tipo || c.excluir) continue;
          if (digitos.startsWith(c.c)) melhor = Math.max(melhor, 100 + c.c.length);
          else if (c.c.startsWith(digitos)) melhor = Math.max(melhor, digitos.length);
        }
        if (melhor >= 0) resultados.push({ anexo, item, pontos: melhor });
      }
    }
  } else {
    const palavras = normalizarTexto(bruto).split(" ").filter((p) => p.length >= 2);
    for (const anexo of anexos) {
      for (const item of anexo.itens) {
        const alvo = normalizarTexto(`${item.texto} ${item.grupo || ""}`);
        if (palavras.every((p) => alvo.includes(p))) resultados.push({ anexo, item, pontos: 0 });
      }
    }
  }
  return resultados
    .map((r, i) => ({ ...r, i }))
    .sort((a, b) => b.pontos - a.pontos || a.i - b.i)
    .slice(0, limite)
    .map(({ anexo, item }) => ({ anexo, item }));
}

// cClassTrib da tabela oficial que cita o anexo na descrição (ex.: "(Anexo I)").
export function cclasstribDoAnexo(tabela, romano) {
  const re = new RegExp(`Anexo ${romano}(?![IVX])`);
  return (Array.isArray(tabela) ? tabela : []).filter((x) => re.test(x.descricao || ""));
}

// Mensagens prontas para clientes. {ola} vira "Olá, Fulano!" e {assinatura}, o nome do escritório.
export const MENSAGENS_CLIENTES = [
  {
    titulo: "Aviso geral da reforma",
    texto: "{ola} A Reforma Tributária está chegando na prática. Pelo calendário atual, em 2027 começa a CBS, no lugar do PIS e da Cofins, e de 2029 a 2033 o IBS substitui aos poucos o ICMS e o ISS. Isso muda preços, notas fiscais e cadastros. Vamos revisar juntos o que muda para a sua empresa.{assinatura}",
  },
  {
    titulo: "Pedido do inventário de 31/12/2026",
    texto: "{ola} Precisamos do inventário do estoque na posição de 31/12/2026, com descrição, NCM, quantidade e valor de compra de cada item. Ele é a base do crédito do estoque na transição da Reforma Tributária. Pode nos enviar logo no início de janeiro?{assinatura}",
  },
  {
    titulo: "Pedido da lista de produtos e serviços",
    texto: "{ola} Para classificar seus produtos e serviços na Reforma Tributária (o código cClassTrib que vai na nota fiscal), precisamos da lista com descrição, NCM ou código do serviço e preço de venda atual. Pode ser a planilha do seu sistema.{assinatura}",
  },
  {
    titulo: "Sistema de notas (ERP)",
    texto: "{ola} Confirme com o fornecedor do seu sistema de notas fiscais se ele já está preparado para os campos de CBS e IBS. Se puder, nos envie o nome do sistema e o contato do suporte, que nós conversamos com eles.{assinatura}",
  },
  {
    titulo: "Revisão de preços",
    texto: "{ola} Com a CBS e o IBS, o imposto passa a ser calculado por fora do preço. Vale revisar sua tabela de preços antes de 2027 para não perder margem. Podemos fazer essa simulação com você.{assinatura}",
  },
];

export function montarMensagem(modelo, { cliente = "", assinatura = "" } = {}) {
  const nome = String(cliente).trim();
  const assin = String(assinatura).trim();
  return modelo.texto
    .replace("{ola}", nome ? `Olá, ${nome}!` : "Olá!")
    .replace("{assinatura}", assin ? `\n\n${assin}` : "");
}

// Resumo das novidades oficiais dos últimos `dias` (datas AAAA-MM-DD).
export function resumoNovidades(itens, hojeIso, dias = 7, limite = 8) {
  const [a, m, d] = hojeIso.split("-").map(Number);
  const desde = new Date(Date.UTC(a, m - 1, d - dias + 1)).toISOString().slice(0, 10);
  const br = (iso) => iso.split("-").reverse().slice(0, 2).join("/");
  const lista = (Array.isArray(itens) ? itens : [])
    .filter((n) => n && n.data >= desde && n.data <= hojeIso && /^https:\/\//.test(n.link || ""));
  if (!lista.length) return { qtd: 0, texto: "" };
  const linhas = [
    `Novidades oficiais da Reforma Tributária (${br(desde)} a ${br(hojeIso)})`,
    "",
    ...lista.slice(0, limite).flatMap((n) => [`• ${n.titulo} (${n.fonte}, ${br(n.data)})`, `  ${n.link}`]),
  ];
  if (lista.length > limite) linhas.push("", `… e mais ${lista.length - limite} ${lista.length - limite === 1 ? "notícia" : "notícias"} da semana.`);
  return { qtd: lista.length, texto: linhas.join("\n") };
}

// Proposta de honorários: serviços sugeridos (o contador marca os que vai oferecer).
export const SERVICOS_PROPOSTA = [
  "Diagnóstico do impacto da Reforma Tributária no negócio",
  "Classificação fiscal (cClassTrib e CST) dos produtos e serviços",
  "Revisão da tabela de preços com CBS e IBS",
  "Inventário do estoque e apuração do crédito do estoque",
  "Adequação do emissor de notas / ERP aos campos de CBS e IBS",
  "Análise do regime: Simples Nacional ou CBS e IBS pelo regime regular",
  "Acompanhamento mensal da transição (2026 a 2033)",
];

function somarDias(iso, dias) {
  const [a, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(a, m - 1, d + dias));
  return t.toISOString().slice(0, 10);
}

/**
 * Monta o texto da proposta. Valores vêm só do que o contador digitou.
 * @returns {{ok:boolean, erro?:string, validade?:string, linhas?:string[]}}
 */
export function montarProposta({ escritorio = "", contato = "", cliente = "", servicos = [], valor, tipo = "unico", condicoes = "", hojeIso, validadeDias = 15 }) {
  const lista = (servicos || []).map((s) => String(s).trim()).filter(Boolean);
  if (!String(cliente).trim()) return { ok: false, erro: "Informe o nome do cliente." };
  if (!lista.length) return { ok: false, erro: "Marque pelo menos um serviço." };
  if (!Number.isFinite(valor) || valor <= 0) return { ok: false, erro: "Informe o valor dos honorários." };
  const dias = Number.isFinite(validadeDias) && validadeDias > 0 ? Math.round(validadeDias) : 15;
  const validade = somarDias(hojeIso, dias);
  const br = (iso) => iso.split("-").reverse().join("/");
  const sufixo = { mensal: " por mês", unico: " (valor único)" }[tipo] || "";
  const linhas = [
    "PROPOSTA DE SERVIÇOS — REFORMA TRIBUTÁRIA",
    "",
    escritorio.trim() ? `De: ${escritorio.trim()}` : null,
    `Para: ${String(cliente).trim()}`,
    `Data: ${br(hojeIso)}`,
    "",
    "A Reforma Tributária (EC 132/2023 e LC 214/2025) troca PIS, Cofins, ICMS e ISS pela CBS e pelo IBS, com transição a partir de 2026. Preços, notas fiscais, cadastros e créditos precisam ser revistos.",
    "",
    "Serviços incluídos:",
    ...lista.map((s) => `• ${s}`),
    "",
    `Investimento: ${formatarMoeda(valor)}${sufixo}`,
    String(condicoes).trim() ? `Condições: ${String(condicoes).trim()}` : null,
    `Proposta válida até ${br(validade)}.`,
    contato.trim() ? `Contato: ${contato.trim()}` : null,
  ].filter((l) => l !== null);
  return { ok: true, validade, linhas };
}

// Cópia de segurança: só as chaves do app; a chave privada (do dono) nunca entra.
const PREFIXO_DADOS = "reformaFacil.";
const NUNCA_COPIAR = ["reformaFacil.chavePrivada.v1"];

export function montarBackup(dados, agoraIso) {
  const itens = {};
  for (const [k, v] of Object.entries(dados || {})) {
    if (k.startsWith(PREFIXO_DADOS) && !NUNCA_COPIAR.includes(k) && typeof v === "string") itens[k] = v;
  }
  return { app: "Reforma Contábil", formato: 1, geradoEm: agoraIso, itens };
}

export function lerBackup(texto) {
  let obj;
  try { obj = JSON.parse(texto); } catch { return { ok: false, erro: "Arquivo inválido." }; }
  if (!obj || obj.app !== "Reforma Contábil" || obj.formato !== 1 || typeof obj.itens !== "object" || !obj.itens) {
    return { ok: false, erro: "Este arquivo não é uma cópia do Reforma Contábil." };
  }
  const itens = {};
  for (const [k, v] of Object.entries(obj.itens)) {
    if (k.startsWith(PREFIXO_DADOS) && !NUNCA_COPIAR.includes(k) && typeof v === "string") itens[k] = v;
  }
  return { ok: true, itens, geradoEm: obj.geradoEm || "" };
}

// Histórico de cálculos: o mais recente primeiro, sem repetidos (mesma `chave`).
// Se a entrada anterior é do mesmo `grupo` e foi gravada há menos de `janelaMs`
// (ainda digitando o valor), ela é substituída em vez de virar outra linha.
export function registrarHistorico(lista, entrada, { limite = 10, janelaMs = 8000 } = {}) {
  let atual = (Array.isArray(lista) ? lista : []).filter((e) => e && e.chave !== entrada.chave);
  const anterior = atual[0];
  if (anterior && anterior.grupo === entrada.grupo && entrada.em - anterior.em < janelaMs) atual = atual.slice(1);
  return [entrada, ...atual].slice(0, limite);
}

// Checklist por cliente: aceita o formato antigo (lista de marcações) e o novo.
export function lerChecklistClientes(salvo) {
  if (Array.isArray(salvo)) return { atual: "", clientes: salvo.some(Boolean) ? { "": salvo } : {} };
  if (salvo && typeof salvo === "object" && salvo.clientes && typeof salvo.clientes === "object") {
    return { atual: typeof salvo.atual === "string" ? salvo.atual : "", clientes: { ...salvo.clientes } };
  }
  return { atual: "", clientes: {} };
}

// Aviso de renovação: null se falta mais que `antecedencia` dias (ou sem validade).
// Datas no formato AAAA-MM-DD.
export function avisoVencimento(validade, hojeIso, antecedencia = 10) {
  if (!validade || !hojeIso) return null;
  const dia = (iso) => { const [a, m, d] = iso.split("-").map(Number); return Date.UTC(a, m - 1, d); };
  const dias = Math.round((dia(validade) - dia(hojeIso)) / 864e5);
  if (dias > antecedencia) return null;
  return { dias, vencido: dias < 0 };
}

// Favoritos: liga/desliga um código mantendo a ordem (o mais recente primeiro).
export function alternarFavorito(lista, codigo, limite = 50) {
  const atual = Array.isArray(lista) ? lista.filter((c) => typeof c === "string") : [];
  if (atual.includes(codigo)) return atual.filter((c) => c !== codigo);
  return [codigo, ...atual].slice(0, limite);
}

// Novidades publicadas depois da última visita (datas AAAA-MM-DD).
// Na primeira visita (sem data guardada) nada é marcado como novo.
export function marcarNovidades(itens, vistoAte) {
  const lista = Array.isArray(itens) ? itens : [];
  const maisRecente = lista.reduce((m, n) => (n && n.data > m ? n.data : m), vistoAte || "");
  const novos = vistoAte ? lista.filter((n) => n && n.data > vistoAte).length : 0;
  return {
    itens: lista.map((n) => ({ ...n, novo: Boolean(vistoAte) && n.data > vistoAte })),
    novos,
    vistoAte: maisRecente || vistoAte || null,
  };
}

export function buscarCodigos(tabela, termo, limite = 20) {
  const t = normalizarTexto(termo);
  if (!t || !Array.isArray(tabela)) return [];

  const apenasNumeros = t.replace(/[\s.\-/]/g, "");
  if (/^\d+$/.test(apenasNumeros)) {
    const pontuar = (item) => {
      const cc = String(item.cclasstrib ?? "");
      const cst = String(item.cst ?? "");
      if (cc === apenasNumeros) return 0;
      if (cst === apenasNumeros) return 1;
      if (cc.startsWith(apenasNumeros)) return 2;
      if (cst.startsWith(apenasNumeros)) return 3;
      if (cc.includes(apenasNumeros)) return 4;
      return -1;
    };
    return tabela
      .map((item, i) => ({ item, p: pontuar(item), i }))
      .filter((x) => x.p >= 0)
      .sort((a, b) => a.p - b.p || a.i - b.i)
      .slice(0, limite)
      .map((x) => x.item);
  }

  const palavras = t.split(" ").filter(Boolean).map(trechosDaPalavra);
  const resultado = [];
  for (const item of tabela) {
    const alvo = item._busca ?? normalizarTexto(item.descricao);
    if (palavras.every((trechos) => trechos.some((x) => alvo.includes(x)))) {
      resultado.push(item);
      if (resultado.length >= limite) break;
    }
  }
  return resultado;
}

/* ------------------------------------------------------------------ */
/* Pix copia e cola (BR Code estático do Banco Central)                */
/* ------------------------------------------------------------------ */

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), exigido pelo BR Code. */
export function crc16(texto) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(texto)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Texto sem acento, maiúsculo, só caracteres aceitos pelos bancos. */
function textoPix(s, max) {
  return String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 .\-]/g, "").trim().toUpperCase().slice(0, max);
}

const campoEmv = (id, valor) => id + String(valor.length).padStart(2, "0") + valor;

/**
 * Monta o "Pix copia e cola" com valor fixo. Funciona em qualquer banco,
 * sem integração: o dinheiro cai direto na chave Pix informada.
 */
function cpfValido(d) {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const digito = (n) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10]);
}

// Deixa a chave Pix no formato que os bancos procuram:
// e-mail em minúsculas; CPF/CNPJ só números; celular como +55DDDNÚMERO.
export function normalizarChavePix(chave) {
  const c = String(chave || "").trim();
  if (!c) return "";
  if (c.includes("@")) return c.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c)) return c.toLowerCase(); // aleatória
  const d = c.replace(/\D/g, "");
  if (c.startsWith("+")) return "+" + d;
  if (/^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(c) || (d.length === 11 && cpfValido(d) && !/^\(/.test(c))) return d; // CPF
  if (d.length === 14 && !/^55\d{2}9/.test(d)) return d; // CNPJ
  if (d.length === 10 || d.length === 11) return "+55" + d; // celular com DDD
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) return "+" + d;
  return c;
}

export function montarPixCopiaECola({ chave, nome, cidade, valor, txid = "***" }) {
  const chaveOk = normalizarChavePix(chave);
  if (!chaveOk) throw new Error("Chave Pix não informada");
  const conta = campoEmv("00", "br.gov.bcb.pix") + campoEmv("01", chaveOk);
  const id = String(txid).replace(/[^A-Za-z0-9*]/g, "").slice(0, 25) || "***";
  const corpo =
    campoEmv("00", "01") +
    campoEmv("26", conta) +
    campoEmv("52", "0000") +
    campoEmv("53", "986") +
    (Number(valor) > 0 ? campoEmv("54", Number(valor).toFixed(2)) : "") +
    campoEmv("58", "BR") +
    campoEmv("59", textoPix(nome, 25) || "REFORMA CONTABIL") +
    campoEmv("60", textoPix(cidade, 15) || "BRASIL") +
    campoEmv("62", campoEmv("05", id)) +
    "6304";
  return corpo + crc16(corpo);
}

/* ------------------------------------------------------------------ */
/* Agenda: prazos como lembretes no calendário do celular (.ics)       */
/* ------------------------------------------------------------------ */

function textoIcs(t) {
  return String(t).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

// Linhas do .ics têm no máximo 75 bytes; as seguintes começam com espaço.
function dobrarLinhaIcs(linha) {
  const partes = [];
  let atual = "";
  let bytes = 0;
  for (const ch of linha) {
    const n = new TextEncoder().encode(ch).length;
    if (bytes + n > (partes.length ? 74 : 75)) { partes.push(atual); atual = ""; bytes = 0; }
    atual += ch;
    bytes += n;
  }
  partes.push(atual);
  return partes.join("\r\n ");
}

/**
 * Monta um arquivo de calendário (.ics) com os prazos (dia inteiro),
 * com lembrete 7 dias antes e 1 dia antes.
 * prazos: [{ data: "AAAA-MM-DD", texto }]; agora: Date (para o carimbo).
 */
export function montarAgendaIcs(prazos, { agora = new Date(), titulo = "Reforma Tributária", link = "" } = {}) {
  const carimbo = agora.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const linhas = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Reforma Contabil//Prazos//PT-BR",
    "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
  ];
  for (const p of prazos) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.data)) continue;
    const [a, m, d] = p.data.split("-").map(Number);
    const fim = new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10).replace(/-/g, "");
    const inicio = p.data.replace(/-/g, "");
    const uid = `${inicio}-${normalizarTexto(p.texto).replace(/[^a-z0-9]+/g, "-").slice(0, 40)}@reforma-contabil`;
    linhas.push(
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${carimbo}`,
      `DTSTART;VALUE=DATE:${inicio}`,
      `DTEND;VALUE=DATE:${fim}`,
      `SUMMARY:${textoIcs(`${titulo}: ${p.texto}`)}`,
      `DESCRIPTION:${textoIcs(p.texto + (link ? `\n${link}` : ""))}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-P7D", `DESCRIPTION:${textoIcs("Em 7 dias: " + p.texto)}`, "END:VALARM",
      "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-P1D", `DESCRIPTION:${textoIcs("Amanhã: " + p.texto)}`, "END:VALARM",
      "END:VEVENT",
    );
  }
  linhas.push("END:VCALENDAR");
  return linhas.map(dobrarLinhaIcs).join("\r\n") + "\r\n";
}
