#!/usr/bin/env node
// Vigia as alíquotas publicadas pela Calculadora de Tributos da Receita.
// NÃO altera o config.js sozinho (a Calculadora pode estar desatualizada em
// relação à lei): só avisa quando algum número muda, para alguém conferir.
//
// Uso:
//   node scripts/vigiar-aliquotas.js                → compara com data/vigia.json
//   node scripts/vigiar-aliquotas.js --aviso arq.md → se mudou, escreve o aviso em arq.md
//
// O resultado da última verificação fica em data/vigia.json.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { API_DADOS_ABERTOS } from "./converter-tabela.js";
import { CONFIG } from "../config.js";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ARQUIVO = resolve(RAIZ, "data/vigia.json");

/** Data consultada: hoje, mas nunca antes do início da CBS (01/01/2027). */
export function dataConsulta(hoje = new Date()) {
  const iso = hoje.toISOString().slice(0, 10);
  return iso < "2027-01-01" ? "2027-01-01" : iso;
}

/** Lista o que mudou entre duas leituras ({ nome: valor }). */
export function compararLeituras(antes = {}, depois = {}) {
  const nomes = new Set([...Object.keys(antes), ...Object.keys(depois)]);
  const mudancas = [];
  for (const nome of nomes) {
    const a = antes[nome] ?? null;
    const d = depois[nome] ?? null;
    if (JSON.stringify(a) !== JSON.stringify(d)) mudancas.push({ nome, antes: a, depois: d });
  }
  return mudancas;
}

async function baixar(caminho) {
  const resp = await fetch(`${API_DADOS_ABERTOS}/${caminho}`, { headers: { Accept: "application/json" } });
  if (!resp.ok) throw new Error(`O site respondeu ${resp.status} em ${caminho}`);
  return resp.json();
}

async function lerAliquotas(data) {
  const q = `data=${data}`;
  const [uniao, uf, mun, versao] = await Promise.all([
    baixar(`aliquota-uniao?${q}`),
    baixar(`aliquota-uf?codigoUf=35&${q}`),               // SP (exemplo: o IBS-teste é igual em todas as UFs)
    baixar(`aliquota-municipio?codigoMunicipio=3550308&${q}`), // São Paulo/SP
    baixar("versao")
  ]);
  return {
    "CBS — alíquota de referência (%)": uniao.aliquotaReferencia ?? null,
    "CBS — alíquota própria da União (%)": uniao.aliquotaPropria ?? null,
    "IBS estadual — referência (%)": uf.aliquotaReferencia ?? null,
    "IBS municipal — referência (%)": mun.aliquotaReferencia ?? null,
    "Versão da base de dados da Calculadora": versao.versaoDb ?? null
  };
}

function montarAviso(mudancas, data) {
  const pct = (v) => `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%`;
  const linhas = mudancas.map((m) => `| ${m.nome} | ${m.antes ?? "—"} | **${m.depois ?? "—"}** |`);
  return [
    `A Calculadora de Tributos da Receita mudou números usados como referência (consulta para ${data.split("-").reverse().join("/")}).`,
    "",
    "| Item | Antes | Agora |",
    "|---|---|---|",
    ...linhas,
    "",
    "**O app NÃO foi alterado.** Valores atuais no `config.js`:",
    `- CBS: ${pct(CONFIG.cbs)} · IBS: ${pct(CONFIG.ibs)} · Crédito do estoque: ${pct(CONFIG.creditoEstoque)} · Regras de ${CONFIG.versaoRegras}`,
    "",
    "**O que fazer:**",
    "1. Confira se a mudança vale para o app (lei, resolução do Senado ou decreto). A Calculadora às vezes fica atrás da lei.",
    "2. Se valer: edite o `config.js` (lápis ✏️ no GitHub), ajuste o número e mude `versaoRegras`. Ou peça ao Claude: *\"atualize o Reforma Contábil com a nova alíquota\"*.",
    "3. Se for só a versão da base de dados, normalmente não há nada a fazer: a tabela de códigos já se atualiza sozinha.",
    "",
    "Feche este aviso depois de conferir."
  ].join("\n");
}

async function principal(args) {
  const data = dataConsulta();
  const agora = await lerAliquotas(data);
  let antes = {};
  try { antes = JSON.parse(readFileSync(ARQUIVO, "utf8")).valores || {}; } catch { /* primeira vez */ }
  const mudancas = compararLeituras(antes, agora);

  if (!mudancas.length) { console.log("Alíquotas da Calculadora sem mudanças."); return; }

  writeFileSync(ARQUIVO, JSON.stringify({ observacao: "Última leitura da Calculadora de Tributos. Atualizado por scripts/vigiar-aliquotas.js — não edite.", valores: agora }, null, 1) + "\n", "utf8");
  const primeiraVez = Object.keys(antes).length === 0;
  console.log(primeiraVez ? "Primeira leitura gravada em data/vigia.json." : `${mudancas.length} mudança(s):`);
  if (primeiraVez) return;
  mudancas.forEach((m) => console.log(` - ${m.nome}: ${m.antes} → ${m.depois}`));

  const i = args.indexOf("--aviso");
  if (i >= 0 && args[i + 1]) writeFileSync(args[i + 1], montarAviso(mudancas, data), "utf8");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal(process.argv.slice(2)).catch((e) => {
    console.error("Erro ao consultar a Calculadora: " + e.message + (e.cause?.code ? ` (${e.cause.code})` : ""));
    process.exit(1);
  });
}
