#!/usr/bin/env node
// Lê as notícias oficiais (RSS) da Receita Federal e do Senado, guarda só as
// que falam da Reforma Tributária e grava em data/novidades.json.
// Sem IA: filtro por palavras-chave. Rodado pelo robô do GitHub a cada hora.
//
// Uso: node scripts/buscar-novidades.js
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizarTexto } from "../calculos.js";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ARQUIVO = resolve(RAIZ, "data/novidades.json");
const MAXIMO = 30;          // quantas notícias guardar
const DIAS_MAXIMOS = 365;   // descarta notícias mais velhas que isso

// Busca do gov.br por "reforma tributária" (só notícias, mais novas primeiro).
const BUSCA = "search_rss?SearchableText=reforma%20tribut%C3%A1ria&sort_on=effective&sort_order=reverse&portal_type=collective.nitf.content";
export const FONTES = [
  { nome: "Receita Federal", url: `https://www.gov.br/receitafederal/pt-br/${BUSCA}` },
  { nome: "Ministério da Fazenda", url: `https://www.gov.br/fazenda/pt-br/${BUSCA}` },
  { nome: "Senado", url: "https://www12.senado.leg.br/noticias/feed/todasnoticias/RSS" }
];

// Assuntos da reforma (procurados no título e no resumo, sem acento).
const ASSUNTOS = [
  /reforma tributaria/, /\bcbs\b/, /\bibs\b/, /imposto seletivo/, /comite gestor/,
  /cclasstrib/, /split payment/, /pagamento dividido/, /lei complementar (n.? ?)?214/, /\blc 214/,
  /\bplp 108/, /aliquota de referencia/, /imposto sobre bens e servicos/,
  /contribuicao social sobre bens e servicos/, /nota tecnica.*(rtc|reforma)/
];
// Palavras que pedem atenção redobrada (adiamento, mudança de data/alíquota).
const IMPORTANTE = [/prorrog/, /\badia\b/, /adiad/, /adiamento/, /suspen/, /nova aliquota/, /muda.* aliquota/, /novo prazo/];

const decodificar = (s) => String(s ?? "")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/<[^>]+>/g, " ")
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
  .replace(/&amp;/g, "&")
  .replace(/\s+/g, " ")
  .trim();

const todos = (item, nome) =>
  [...item.matchAll(new RegExp(`<${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</${nome}>`, "g"))].map((m) => decodificar(m[1]));

/** "2026/12/19 16:03:00 GMT-3" ou "2026-12-18T20:27:34Z" → "2026-12-19" */
export function lerData(texto) {
  const m = String(texto || "").match(/(\d{4})[-/](\d{2})[-/](\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

const campo = (item, nome) => {
  const m = item.match(new RegExp(`<${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</${nome}>`));
  return m ? decodificar(m[1]) : "";
};

/** Lê itens de RSS 2.0 ou RSS 1.0 (RDF). Ignora pastas e imagens do gov.br. */
export function lerFeed(xml, fonte) {
  const itens = [];
  for (const bruto of String(xml).match(/<item[\s>][\s\S]*?<\/item>/g) || []) {
    const titulo = campo(bruto, "title");
    const link = campo(bruto, "link");
    const data = campo(bruto, "pubDate") || campo(bruto, "dc:date");
    const tipo = normalizarTexto(campo(bruto, "dc:type"));
    if (!titulo || !/^https:\/\//.test(link)) continue;
    if (tipo && !/noticia|news|nitf/.test(tipo)) continue;            // pastas, coleções, imagens
    if (/\.(png|jpe?g|gif|pdf)(\/view)?$/i.test(link)) continue;
    itens.push({
      titulo,
      link,
      data: lerData(data),
      fonte,
      resumo: `${todos(bruto, "dc:subject").join(" ")} ${campo(bruto, "description")}`.slice(0, 500)
    });
  }
  return itens;
}

/** Fica só com o que é da reforma e marca o que é importante. */
export function filtrarReforma(itens) {
  return itens
    .map((n) => {
      const texto = normalizarTexto(`${n.titulo} ${n.resumo}`);
      if (!ASSUNTOS.some((r) => r.test(texto))) return null;
      if (/\bconcurso\b|\bedital\b/.test(normalizarTexto(n.titulo))) return null;
      const { resumo, ...resto } = n;
      return { ...resto, importante: IMPORTANTE.some((r) => r.test(texto)) };
    })
    .filter(Boolean);
}

/** Junta com as já guardadas, sem repetir, mais recentes primeiro. */
export function juntar(antigas, novas, hoje = new Date()) {
  const limite = new Date(hoje.getTime() - DIAS_MAXIMOS * 864e5).toISOString().slice(0, 10);
  // Sem repetir: mesmo link ou mesmo título (Receita e Fazenda publicam a mesma notícia).
  const vistos = new Set();
  const unicas = [];
  for (const n of [...novas, ...antigas]) {
    const chaveTitulo = normalizarTexto(n.titulo);
    if (vistos.has(n.link) || vistos.has(chaveTitulo)) continue;
    vistos.add(n.link); vistos.add(chaveTitulo);
    unicas.push(n);
  }
  return unicas
    .filter((n) => !n.data || n.data >= limite)
    .sort((a, b) => String(b.data).localeCompare(String(a.data)))
    .slice(0, MAXIMO);
}

async function principal() {
  let antigas = [];
  try { antigas = JSON.parse(readFileSync(ARQUIVO, "utf8")).itens || []; } catch { /* primeira vez */ }

  const novas = [];
  let falhas = 0;
  for (const f of FONTES) {
    try {
      const resp = await fetch(f.url, { headers: { "User-Agent": "reforma-facil (github.com/SergiodaMota/reforma-facil)" } });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const lidas = filtrarReforma(lerFeed(await resp.text(), f.nome));
      console.log(`${f.nome}: ${lidas.length} notícia(s) da reforma no feed.`);
      novas.push(...lidas);
    } catch (e) {
      falhas++;
      console.log(`${f.nome}: não foi possível ler agora (${e.message}${e.cause?.code ? " " + e.cause.code : ""}).`);
    }
  }
  if (falhas === FONTES.length) { console.error("Nenhuma fonte respondeu. Nada foi gravado."); process.exit(1); }

  const itens = juntar(antigas, novas);
  if (JSON.stringify(itens) === JSON.stringify(antigas)) { console.log("Sem notícias novas."); return; }
  writeFileSync(ARQUIVO, JSON.stringify({ observacao: "Gerado por scripts/buscar-novidades.js — não edite.", itens }, null, 1) + "\n", "utf8");
  console.log(`Gravado: ${itens.length} notícia(s) em data/novidades.json.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal();
