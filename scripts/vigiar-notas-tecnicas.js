// Vigia a lista de Notas Técnicas do Portal da NF-e e grava em
// data/notas-tecnicas.json. Nota nova (que não estava na última leitura)
// ganha a data em que foi vista; o app mostra as recentes nas Novidades.
//
// Uso: node scripts/vigiar-notas-tecnicas.js            (baixa do portal)
//      node scripts/vigiar-notas-tecnicas.js --arquivo pagina.html
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ARQUIVO = resolve(RAIZ, "data/notas-tecnicas.json");
export const URL_NOTAS = "https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo=04BIflQt1aY=";

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ccedil: "ç", atilde: "ã", otilde: "õ", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", acirc: "â", ecirc: "ê", ocirc: "ô", agrave: "à" };
function limpar(html) {
  return String(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === "#") return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
      return ENT[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

const RE_NT = /\b(?:Nota\s+T\S{1,2}cnica|NT)\s*(?:n[º°.]?\s*)?(\d{4})[.\s/]?(\d{3})(?:\s*[-–]?\s*v(?:ers[ãa]o)?\s*\.?\s*(\d+(?:[.,]\d+)*))?/i;

/** Lê a página do portal e devolve as notas técnicas { titulo, link, codigo, data }. */
export function lerNotasTecnicas(html, base = URL_NOTAS) {
  const s = String(html || "");
  const notas = [];
  const vistos = new Set();
  const reA = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  let fimAnterior = 0;
  while ((m = reA.exec(s))) {
    const inicioTrecho = fimAnterior;
    fimAnterior = reA.lastIndex;
    let titulo = limpar(m[2]);
    // Link "Download"/"Visualizar": o título fica no texto logo antes do link.
    if (!RE_NT.test(titulo)) {
      const antes = limpar(s.slice(Math.max(inicioTrecho, m.index - 1500), m.index));
      const achado = antes.match(new RegExp(RE_NT.source + "[^|]{0,200}$", "i"));
      if (!achado) continue;
      titulo = achado[0].trim();
    }
    const nt = titulo.match(RE_NT);
    const codigo = `${nt[1]}.${nt[2]}${nt[3] ? " v" + nt[3].replace(",", ".") : ""}`;
    let link;
    try { link = new URL(m[1].replace(/&amp;/g, "&"), base).href; } catch { continue; }
    if (!/^https:\/\//.test(link)) continue;
    const chave = codigo + "|" + titulo.slice(0, 80);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    // Data: no trecho desde o link anterior até este; senão, logo depois (até o próximo link).
    const proximo = s.indexOf("<a", reA.lastIndex);
    const reData = /(\d{2})\/(\d{2})\/(\d{4})/g;
    const antesTxt = limpar(s.slice(Math.max(inicioTrecho, m.index - 1500), m.index));
    const depoisTxt = limpar(s.slice(reA.lastIndex, proximo < 0 ? reA.lastIndex + 300 : Math.min(proximo, reA.lastIndex + 300)));
    const datasAntes = [...antesTxt.matchAll(reData)];
    const data = (datasAntes.length ? datasAntes[datasAntes.length - 1] : depoisTxt.match(/(\d{2})\/(\d{2})\/(\d{4})/) || []).slice(1);
    // "Nota Técnica 2026.013 v.1.00 - Publicada em 18/12/2026": a data do título vale mais.
    const pub = titulo.match(/\s*[-–]?\s*Publicad[ao]\s+em\s+(\d{2})\/(\d{2})\/(\d{4})\s*$/i);
    const dataFinal = pub ? [pub[1], pub[2], pub[3]] : data;
    if (pub) titulo = titulo.slice(0, pub.index).trim();
    notas.push({ titulo: titulo.slice(0, 200), link, codigo, data: dataFinal.length ? `${dataFinal[2]}-${dataFinal[1]}-${dataFinal[0]}` : "" });
  }
  return notas;
}

function diasEntre(deIso, ateIso) {
  const d = (iso) => { const [a, m, dd] = iso.split("-").map(Number); return Date.UTC(a, m - 1, dd); };
  return Math.round((d(ateIso) - d(deIso)) / 864e5);
}

/** Junta com a leitura anterior: nota nova ganha `vistaEm`; a primeira leitura vira base (sem "nova"). */
export function juntarNotas(anteriores, lidas, hojeIso, maximo = 60) {
  const antes = new Map((anteriores || []).map((n) => [n.codigo + "|" + n.titulo, n]));
  const primeira = !anteriores || anteriores.length === 0;
  const novas = [];
  const itens = lidas.map((n) => {
    const velha = antes.get(n.codigo + "|" + n.titulo);
    if (velha) return { ...n, vistaEm: velha.vistaEm || "" };
    if (!primeira) novas.push(n);
    // Na primeira leitura, só conta como nova a nota publicada nos últimos 15 dias.
    if (primeira) return { ...n, vistaEm: n.data && diasEntre(n.data, hojeIso) <= 15 ? n.data : "" };
    return { ...n, vistaEm: hojeIso };
  });
  return { itens: itens.slice(0, maximo), novas };
}

async function principal() {
  const args = process.argv.slice(2);
  let html;
  if (args[0] === "--arquivo") {
    const bytes = readFileSync(args[1]);
    const charset = (bytes.subarray(0, 4000).toString("latin1").match(/charset\s*=\s*["']?([\w-]+)/i) || [])[1] || "utf-8";
    try { html = new TextDecoder(charset).decode(bytes); } catch { html = new TextDecoder("utf-8").decode(bytes); }
  }
  else {
    const r = await fetch(URL_NOTAS, { headers: { "User-Agent": "Mozilla/5.0 (compatible; ReformaContabil/1.0)", Accept: "text/html" } });
    if (!r.ok) throw new Error(`Portal da NF-e respondeu ${r.status}`);
    html = await r.text();
  }
  const lidas = lerNotasTecnicas(html);
  console.log(`Portal da NF-e: ${lidas.length} nota(s) técnica(s) na página.`);
  for (const n of lidas.slice(0, 8)) console.log(`  - ${n.codigo} ${n.data} ${n.titulo.slice(0, 100)}`);
  if (lidas.length < 3) {
    console.log("Página com formato inesperado. Trecho do texto:\n" + limpar(html).slice(0, 2500));
    throw new Error("Poucas notas lidas — arquivo mantido.");
  }
  let anterior = null;
  try { anterior = JSON.parse(readFileSync(ARQUIVO, "utf8")); } catch { /* primeira vez */ }
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); // horário de Brasília
  const { itens, novas } = juntarNotas(anterior ? anterior.itens : [], lidas, hoje);
  if (anterior && JSON.stringify(anterior.itens) === JSON.stringify(itens)) { console.log("Notas técnicas: nada novo."); return; }
  writeFileSync(ARQUIVO, JSON.stringify({ observacao: "Gerado por scripts/vigiar-notas-tecnicas.js — não edite.", url: URL_NOTAS, conferidoEm: hoje, itens }, null, 1) + "\n");
  console.log(novas.length ? `Notas técnicas novas: ${novas.map((n) => n.codigo).join(", ")}` : "Notas técnicas gravadas (base).");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().catch((e) => { console.error(e.message + (e.cause ? ` (${e.cause.code || e.cause.message})` : "")); process.exit(1); });
}
