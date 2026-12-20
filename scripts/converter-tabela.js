#!/usr/bin/env node
// Converte a planilha oficial de Classificação Tributária (cClassTrib),
// exportada do Excel para .csv, em data/cclasstrib.json.
//
// Uso:
//   node scripts/converter-tabela.js --baixar          (baixa da Calculadora de Tributos da Receita)
//   node scripts/converter-tabela.js --baixar --data 2027-01-01
//   node scripts/converter-tabela.js caminho/da/tabela.csv
//   node scripts/converter-tabela.js tabela.csv --versao "NT 2025.002 v1.30 — 10/12/2026"
//   node scripts/converter-tabela.js tabela.csv --saida data/cclasstrib.json
//
// Sem dependências. Com --baixar, usa a API pública de dados abertos da
// Calculadora de Tributos (piloto-cbs.tributos.gov.br). Com um arquivo, aceita CSV separado por ";", "," ou TAB, em UTF-8 ou
// Windows-1252 (padrão do Excel no Windows). Arquivos .xlsx precisam ser
// exportados para CSV antes (Excel: Arquivo → Salvar como → CSV).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, basename, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseValor, normalizarTexto, descreverReducao } from "../calculos.js";

/* ------------------------- leitura do arquivo ------------------------- */

export function decodificar(buffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

/** Escolhe o separador mais frequente (fora de aspas) nas primeiras linhas. */
export function detectarSeparador(texto) {
  const amostra = texto.slice(0, 20000);
  const contagem = { ";": 0, ",": 0, "\t": 0 };
  let aspas = false;
  for (const ch of amostra) {
    if (ch === '"') aspas = !aspas;
    else if (!aspas && ch in contagem) contagem[ch]++;
  }
  return Object.entries(contagem).sort((a, b) => b[1] - a[1])[0][0];
}

/** CSV completo (RFC 4180): aspas, aspas duplicadas e quebras de linha dentro de células. */
export function lerCsv(texto, separador = detectarSeparador(texto)) {
  texto = texto.replace(/^\uFEFF/, "");
  const linhas = [];
  let linha = [];
  let celula = "";
  let aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (aspas) {
      if (ch === '"') {
        if (texto[i + 1] === '"') { celula += '"'; i++; } else aspas = false;
      } else celula += ch;
    } else if (ch === '"') {
      aspas = true;
    } else if (ch === separador) {
      linha.push(celula); celula = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && texto[i + 1] === "\n") i++;
      linha.push(celula); celula = "";
      linhas.push(linha); linha = [];
    } else {
      celula += ch;
    }
  }
  if (celula !== "" || linha.length) { linha.push(celula); linhas.push(linha); }
  return linhas
    .map((l) => l.map((c) => c.trim()))
    .filter((l) => l.some((c) => c !== ""));
}

/* ------------------------- mapeamento de colunas ------------------------- */

const compacto = (s) => normalizarTexto(s).replace(/[^a-z0-9]/g, "");

/**
 * Descobre as colunas pelo nome do cabeçalho. Nomes da planilha oficial:
 * "CST-IBS/CBS", "Descrição CST-IBS/CBS", "cClassTrib", "Nome cClassTrib",
 * "Descrição cClassTrib", "LC 214/25", "pRedIBS", "pRedCBS", "Fim Vigência"...
 */
export function mapearColunas(cabecalho) {
  const h = cabecalho.map(compacto);
  const achar = (...testes) => {
    for (const t of testes) {
      const i = h.findIndex(t);
      if (i >= 0) return i;
    }
    return -1;
  };
  const col = {
    cclasstrib: achar((c) => c === "cclasstrib", (c) => c.includes("cclasstrib") && !c.includes("descr") && !c.includes("nome")),
    cst: achar((c) => /^cst(ibscbs)?$/.test(c), (c) => c.startsWith("cst") && !c.includes("descr")),
    descricao: achar((c) => c.includes("descr") && c.includes("cclasstrib"), (c) => c.includes("descr") && !c.includes("cst")),
    nome: achar((c) => c.includes("nome") && c.includes("cclasstrib")),
    descricaoCst: achar((c) => c.includes("descr") && c.includes("cst")),
    pRedIBS: achar((c) => c.includes("predibs"), (c) => c.includes("reducao") && c.includes("ibs")),
    pRedCBS: achar((c) => c.includes("predcbs"), (c) => c.includes("reducao") && c.includes("cbs")),
    fundamento: achar((c) => c.startsWith("lc214"), (c) => c.includes("fundamento"), (c) => c.includes("baselegal"), (c) => c.includes("dispositivo"), (c) => c === "artigo"),
    tipoAliquota: achar((c) => c.includes("tipo") && c.includes("aliquota")),
    fimVigencia: achar((c) => c.includes("fim") && c.includes("vigencia"))
  };
  return col;
}

/**
 * Texto da coluna "Redução". Para códigos sem alíquota (isenção, imunidade,
 * suspensão…) mostra o tratamento, porque "Sem redução" daria a ideia errada.
 */
export function textoReducao({ pRedIBS = 0, pRedCBS = 0, tipoAliquota = "", tratamento = "" }) {
  const t = String(tratamento || "").trim();
  if (normalizarTexto(tipoAliquota) === "sem aliquota" && t) return t;
  if (pRedIBS > 0 || pRedCBS > 0) return descreverReducao(pRedIBS, pRedCBS);
  if (!t || /^tributacao integral/.test(normalizarTexto(t))) return "Sem redução";
  return `Sem redução (${t})`;
}

function formatarFundamento(textoCurto) {
  const t = String(textoCurto || "").replace(/\\n|\s+/g, " ").replace(/ ([,.;])/g, "$1").trim();
  if (!t) return "";
  return /^art/i.test(t) ? `LC 214/2025, ${t}` : t;
}

function lerData(s) {
  const t = String(s || "").trim();
  let m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return null;
}

function percentual(s) {
  if (s == null || String(s).trim() === "") return 0;
  const n = parseValor(String(s).replace("%", ""));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Converte as linhas do CSV em itens do app.
 * @returns {{itens: object[], ignorados: {vencidos:number, semCodigo:number}, colunas: object}}
 */
export function converterLinhas(linhas, { hoje = new Date() } = {}) {
  // O cabeçalho pode não estar na 1ª linha (título da planilha acima dele).
  const idxCab = linhas.slice(0, 15).findIndex((l) => l.some((c) => compacto(c) === "cclasstrib"));
  if (idxCab < 0) throw new Error('Não encontrei a coluna "cClassTrib" no cabeçalho. Confira se exportou a aba certa da planilha.');
  const col = mapearColunas(linhas[idxCab]);
  if (col.cst < 0) throw new Error('Não encontrei a coluna do CST (ex.: "CST-IBS/CBS").');
  if (col.descricao < 0 && col.nome < 0) throw new Error("Não encontrei a coluna de descrição.");

  const pegar = (l, i) => (i >= 0 ? (l[i] ?? "").trim() : "");
  const ignorados = { vencidos: 0, semCodigo: 0 };
  const vistos = new Set();
  const itens = [];

  for (const l of linhas.slice(idxCab + 1)) {
    const codigo = pegar(l, col.cclasstrib).replace(/\D/g, "");
    const cst = pegar(l, col.cst).replace(/\D/g, "");
    if (!codigo || !cst) { ignorados.semCodigo++; continue; }

    const fim = lerData(pegar(l, col.fimVigencia));
    if (fim && fim < hoje) { ignorados.vencidos++; continue; }

    const cclasstrib = codigo.padStart(6, "0"); // Excel costuma apagar zeros à esquerda
    if (vistos.has(cclasstrib)) continue;
    vistos.add(cclasstrib);

    const nome = pegar(l, col.nome).replace(/\s+/g, " ");
    const descricao = (pegar(l, col.descricao) || nome).replace(/\s+/g, " ");
    const pRedIBS = percentual(pegar(l, col.pRedIBS));
    const pRedCBS = percentual(pegar(l, col.pRedCBS));
    let fundamento = pegar(l, col.fundamento).replace(/\s+/g, " ");
    if (fundamento && col.fundamento >= 0 && compacto(linhas[idxCab][col.fundamento]).startsWith("lc214") && !/lc|lei/i.test(fundamento)) {
      fundamento = `LC 214/2025, ${fundamento}`;
    }

    const item = {
      cst: cst.padStart(3, "0"),
      cclasstrib,
      descricao,
      reducao: textoReducao({ pRedIBS, pRedCBS, tipoAliquota: pegar(l, col.tipoAliquota), tratamento: pegar(l, col.descricaoCst) }),
      pRedIBS,
      pRedCBS,
      fundamento
    };
    if (nome && nome !== descricao) item.nome = nome;
    itens.push(item);
  }

  itens.sort((a, b) => a.cclasstrib.localeCompare(b.cclasstrib));
  return { itens, ignorados, colunas: col };
}

/* ------------------------- API da Calculadora de Tributos ------------------------- */

export const API_DADOS_ABERTOS =
  "https://piloto-cbs.tributos.gov.br/servico/calculadora-consumo/api/calculadora/dados-abertos";

/**
 * Junta as respostas de /classificacoes-tributarias/cbs-ibs e /fundamentacoes-legais
 * no formato do app. O CST vem das fundamentações (cada cClassTrib pertence a um CST).
 */
export function converterApi(classificacoes, fundamentacoes) {
  const fund = new Map((fundamentacoes || []).map((f) => [String(f.codigoClassificacaoTributaria), f]));
  const itens = [];
  for (const c of classificacoes || []) {
    const cclasstrib = String(c.codigo ?? "").replace(/\D/g, "").padStart(6, "0");
    const f = fund.get(cclasstrib) || {};
    const cst = String(f.codigoSituacaoTributaria ?? cclasstrib.slice(0, 3)).padStart(3, "0");
    const pRedCBS = Number(c.percentualReducaoCbs) || 0;
    const pRedIBS = Number(c.percentualReducaoIbsUf) || 0;
    itens.push({
      cst,
      cclasstrib,
      descricao: String(c.descricao || f.descricaoClassificacaoTributaria || "").replace(/\s+/g, " ").trim(),
      reducao: textoReducao({ pRedIBS, pRedCBS, tipoAliquota: c.tipoAliquota, tratamento: c.descricaoTratamentoTributario }),
      pRedIBS,
      pRedCBS,
      fundamento: formatarFundamento(f.textoCurto)
    });
  }
  itens.sort((a, b) => a.cclasstrib.localeCompare(b.cclasstrib));
  return { itens };
}

async function baixarJson(url) {
  const resp = await fetch(url, { headers: { Accept: "application/json" } });
  if (!resp.ok) throw new Error(`O site respondeu ${resp.status} em ${url}`);
  return resp.json();
}

async function baixarDaApi(data) {
  const q = `?data=${encodeURIComponent(data)}`;
  console.log(`Baixando da Calculadora de Tributos (Receita Federal), data ${data}…`);
  const [classificacoes, fundamentacoes, versao] = await Promise.all([
    baixarJson(`${API_DADOS_ABERTOS}/classificacoes-tributarias/cbs-ibs${q}`),
    baixarJson(`${API_DADOS_ABERTOS}/fundamentacoes-legais${q}`),
    baixarJson(`${API_DADOS_ABERTOS}/versao`).catch(() => ({}))
  ]);
  const { itens } = converterApi(classificacoes, fundamentacoes);
  const [a, m, d] = data.split("-");
  const base = versao.versaoDb ? `, base ${versao.versaoDb}${versao.dataVersaoDb ? " de " + versao.dataVersaoDb.split("-").reverse().join("/") : ""}` : "";
  return {
    itens,
    versao: `Calculadora de Tributos da Receita — vigente em ${d}/${m}/${a}${base}`,
    fonte: `${API_DADOS_ABERTOS}/classificacoes-tributarias/cbs-ibs${q}`
  };
}

/* ------------------------- linha de comando ------------------------- */

function argumento(nome, args) {
  const i = args.indexOf(nome);
  return i >= 0 ? args[i + 1] : undefined;
}

async function principal(args) {
  const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const COM_VALOR = ["--versao", "--saida", "--data"];
  const entrada = args.find((a, i) => !a.startsWith("--") && !COM_VALOR.includes(args[i - 1]));
  const baixar = args.includes("--baixar");
  if (!entrada && !baixar) {
    console.log("Uso:");
    console.log("  node scripts/converter-tabela.js --baixar [--data AAAA-MM-DD]");
    console.log('  node scripts/converter-tabela.js caminho/da/tabela.csv [--versao "texto"] [--saida data/cclasstrib.json]');
    process.exit(1);
  }

  let itens, ignorados = {}, versao, fonte;
  if (baixar) {
    const data = argumento("--data", args) || new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error("Use a data no formato AAAA-MM-DD, ex.: 2027-01-01");
    ({ itens, versao, fonte } = await baixarDaApi(data));
  } else {
    if (/\.xlsx?$/i.test(entrada)) {
      throw new Error("Este script lê .csv. Abra a planilha no Excel e use Arquivo → Salvar como → CSV (separado por ponto e vírgula).");
    }
    const texto = decodificar(readFileSync(entrada));
    ({ itens, ignorados } = converterLinhas(lerCsv(texto)));
    versao = `${basename(entrada)} (convertida em ${new Date().toLocaleDateString("pt-BR")})`;
    fonte = basename(entrada);
  }
  if (itens.length === 0) throw new Error("Nenhum código encontrado. Nada foi gravado.");

  versao = argumento("--versao", args) || versao;
  const saida = resolve(argumento("--saida", args) || resolve(raiz, "data/cclasstrib.json"));
  const json = { versao, exemplo: false, fonte, geradoEm: new Date().toISOString().slice(0, 10), itens };

  // Sem mudança nos códigos: não regrava (evita atualizações à toa).
  try {
    const atual = JSON.parse(readFileSync(saida, "utf8"));
    if (!atual.exemplo && JSON.stringify(atual.itens) === JSON.stringify(itens) && !argumento("--versao", args)) {
      console.log(`Sem mudanças: os ${itens.length} códigos são iguais aos de ${saida}. Nada foi gravado.`);
      return;
    }
  } catch { /* arquivo ainda não existe ou é inválido: grava */ }

  mkdirSync(dirname(saida), { recursive: true });
  writeFileSync(saida, JSON.stringify(json, null, 1) + "\n", "utf8");
  console.log(`OK: ${itens.length} códigos gravados em ${saida}`);
  if (ignorados.vencidos) console.log(`   ${ignorados.vencidos} códigos com vigência encerrada foram deixados de fora.`);
  if (ignorados.semCodigo) console.log(`   ${ignorados.semCodigo} linhas sem cClassTrib/CST foram ignoradas.`);
  console.log(`   Versão mostrada no app: ${versao}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  principal(process.argv.slice(2)).catch((e) => {
    const causa = e.cause && e.cause.code ? ` (${e.cause.code})` : "";
    console.error("Erro: " + e.message + causa);
    if (process.argv.includes("--baixar")) console.error("Sem acesso ao site? Baixe a planilha oficial, salve como CSV e rode com o caminho do arquivo (veja o README).");
    process.exit(1);
  });
}
