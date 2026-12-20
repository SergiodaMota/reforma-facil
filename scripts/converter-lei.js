// Baixa o texto oficial da LC 214/2025 (Planalto) e grava data/lc214.json,
// um artigo por item, para a tela "Consultar a lei" funcionar offline.
//
// Uso:
//   node scripts/converter-lei.js --baixar          (baixa do Planalto)
//   node scripts/converter-lei.js --arquivo lcp214.htm
//
// Texto revogado (riscado no site do Planalto) é descartado; as notas
// "(Redação dada pela...)" e "(Revogado pela...)" são mantidas.
// Os Anexos (listas de NCM) ficam de fora: o app leva ao site oficial.

import { readFileSync, writeFileSync } from "node:fs";

export const URL_LEI = "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm";

const ENTIDADES = { nbsp: " ", amp: "&", quot: '"', lt: "<", gt: ">", ordm: "º", ordf: "ª", sect: "§", deg: "°", ndash: "–", mdash: "—", laquo: "«", raquo: "»" };

function decodificarEntidades(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTIDADES[e.toLowerCase()] ?? m;
  });
}

/** Remove os elementos com estilo "line-through" (texto antigo riscado), respeitando o aninhamento. */
export function removerRiscados(html) {
  const abre = /<([a-z][a-z0-9]*)\b[^>]*text-decoration\s*:\s*line-through[^>]*>/gi;
  let saida = "";
  let pos = 0;
  let m;
  while ((m = abre.exec(html))) {
    if (m.index < pos) continue;
    const tag = m[1].toLowerCase();
    const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
    re.lastIndex = m.index + m[0].length;
    let nivel = 1;
    let fim = html.length;
    let t;
    while ((t = re.exec(html))) {
      nivel += t[1] ? -1 : 1;
      if (nivel === 0) { fim = t.index + t[0].length; break; }
    }
    saida += html.slice(pos, m.index);
    pos = fim;
    abre.lastIndex = fim;
  }
  return saida + html.slice(pos);
}

/** HTML da lei → lista de parágrafos de texto limpo. */
export function paragrafosDoHtml(html) {
  let h = html;
  const corte = h.search(/<a name="anexo/i);
  if (corte > 0) h = h.slice(0, corte);
  h = removerRiscados(h)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<strike[\s\S]*?<\/strike>/gi, "")
    .replace(/<(s|del)>[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|h\d|tr|li)>/gi, "\n\u0000\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\s*Produção\s+de\s+efeitos/g, "");
  return decodificarEntidades(h)
    .split("\u0000")
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

const RE_TITULO = /^(LIVRO|T[ÍI]TULO|CAP[ÍI]TULO|Se[çc][ãa]o|Subse[çc][ãa]o)\s+([IVXLCDM]+|[ÚU]NIC[OA])\b/i;
const NIVEL = { livro: 0, titulo: 1, capitulo: 2, secao: 3, subsecao: 4 };

function nivelDe(palavra) {
  const p = palavra.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return NIVEL[p];
}

/** Parágrafos → artigos { n, rotulo, contexto, texto }. */
export function extrairArtigos(paragrafos) {
  const artigos = [];
  const hierarquia = [];
  let atual = null;
  let esperandoNome = -1;

  for (const p of paragrafos) {
    if (/^Bras[íi]lia,\s+\d/.test(p)) break;

    const t = p.match(RE_TITULO);
    if (t && p.length < 120) {
      const nivel = nivelDe(t[1]);
      hierarquia.length = nivel;
      hierarquia[nivel] = p.replace(/\s*\(.*$/, "");
      esperandoNome = nivel;
      continue;
    }
    if (esperandoNome >= 0 && !/^Art\.\s*\d/.test(p) && p.length < 200 && !/^\(/.test(p)) {
      hierarquia[esperandoNome] += " — " + p.replace(/\s*\((Inclu|Reda|Vide).*$/, "");
      esperandoNome = -1;
      continue;
    }
    esperandoNome = -1;

    const a = p.match(/^Art\.\s*(\d+)\s*(?:[º°o]\s*)?(-\s*[A-Z]\b)?/);
    if (a) {
      const n = a[1] + (a[2] ? "-" + a[2].replace(/[-\s]/g, "") : "");
      atual = { n, rotulo: `Art. ${n}`, contexto: hierarquia.filter(Boolean).join(" › "), texto: [p] };
      artigos.push(atual);
      continue;
    }
    if (atual) atual.texto.push(p);
  }
  return artigos.map((x) => ({ ...x, texto: x.texto.join("\n") }));
}

const ROMANOS = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"];

/** Códigos de um trecho de texto: NBS (1.DDDD…), NCM (com pontos) e "Capítulo N". */
function codigosDoTexto(texto) {
  const codigos = [];
  let t = ` ${texto} `;
  t = t.replace(/(?<![\d.])1\.\d{4}(?:\.\d{1,2})*(?![\d])/g, (m) => { codigos.push({ tipo: "nbs", c: m.replace(/\./g, "") }); return " "; });
  t = t.replace(/Cap[íi]tulo\s+(\d{1,2})(?!\d)/gi, (m, n) => { codigos.push({ tipo: "ncm", c: n.padStart(2, "0") }); return " "; });
  t.replace(/(?<![\d./])(\d{2}\.\d{2}(?:\.\d{2}){0,2}|\d{4}(?:\.\d{1,4}){1,2})(?![\d/])/g, (m) => {
    codigos.push({ tipo: "ncm", c: m.replace(/\./g, "") });
    return m;
  });
  return codigos;
}

/**
 * Códigos de um item de anexo. Trechos depois de "exceto"/"exclusive"/"ressalvados"
 * (até o próximo ";") são exclusões. Se a coluna de código existe, ela manda.
 */
export function codigosDoItem(descricao, coluna = "") {
  const RE_EXC = /(exceto|exclusive|ressalvad[oa]s?)[^;:)]*/gi;
  const exclusoes = [];
  const semExcecoes = String(descricao).replace(RE_EXC, (m) => { exclusoes.push(...codigosDoTexto(m)); return " "; });
  const daColuna = codigosDoTexto(coluna);
  const inclusoes = daColuna.length ? daColuna : codigosDoTexto(semExcecoes);
  const vistos = new Set();
  const unicos = (lista, excluir) => lista
    .filter((x) => { const k = (excluir ? "-" : "+") + x.tipo + x.c; if (vistos.has(k)) return false; vistos.add(k); return true; })
    .map((x) => (excluir ? { ...x, excluir: true } : x));
  return [...unicos(inclusoes, false), ...unicos(exclusoes, true)];
}

/** Anexos I a XV (listas com redução de alíquota): itens com texto e códigos. */
export function extrairAnexos(html, artigos = []) {
  const partes = html.split(/<a\s+name="(anexo\d+)"\s*>\s*<\/a>/i);
  const anexos = [];
  for (let i = 1; i < partes.length; i += 2) {
    const n = Number(partes[i].replace(/\D/g, ""));
    if (!(n >= 1 && n <= 15)) continue;
    const corpo = removerRiscados(partes[i + 1]).replace(/<strike[\s\S]*?<\/strike>/gi, "");
    const texto = decodificarEntidades(corpo.replace(/\s+/g, " ")
      .replace(/<\/(td|th)>/gi, " \u0001 ").replace(/<\/tr>/gi, "\n").replace(/<[^>]+>/g, " "));
    const linhas = texto.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
    const titulo = (linhas.shift() || "").split("\u0001")[0].replace(/\s*ITEM\s*$/i, "").replace(/^ANEXO\s+[IVX]+\s*/i, "").trim();
    const reducao = /REDU[ÇC][ÃA]O A ZERO|REDU[ÇC][ÃA]O DE 100%/i.test(titulo) ? 100
      : /REDU[ÇC][ÃA]O DE 60%/i.test(titulo) ? 60 : /REDU[ÇC][ÃA]O DE 30%/i.test(titulo) ? 30 : 0;
    if (!reducao) continue; // revogado ou sem redução
    const itens = [];
    let grupo = "";
    for (const l of linhas) {
      const cel = l.split("\u0001").map((c) => c.trim()).filter(Boolean);
      if (cel.length < 2 || !/^\d+(\.\d+)?$/.test(cel[0])) continue;
      const [item, descricao, ...resto] = cel;
      const codigo = resto.join(" ");
      if (!codigo && descricao === descricao.toUpperCase()) { grupo = descricao; continue; }
      if (/^\(VETADO\)/.test(descricao)) continue;
      const completo = `${descricao}${codigo ? " — " + codigo : ""}`;
      itens.push({
        item,
        texto: completo,
        grupo: item.includes(".") ? grupo : "",
        codigos: codigosDoItem(descricao, codigo),
        ressalva: /exceto|ressalvad|em conformidade|desde que|destinad/i.test(descricao),
      });
    }
    const romano = ROMANOS[n];
    const re = new RegExp(`Anexo ${romano}(?![IVX])`);
    const artigo = (artigos.find((a) => re.test(a.texto)) || {}).n || "";
    anexos.push({ n, romano, titulo, reducao, artigo, itens });
  }
  return anexos;
}

export function converterLei(html, agoraIso) {
  const artigos = extrairArtigos(paragrafosDoHtml(html));
  return {
    observacao: "Gerado por scripts/converter-lei.js a partir do site do Planalto — não edite.",
    lei: "Lei Complementar nº 214, de 16 de janeiro de 2025",
    url: URL_LEI,
    baixadoEm: agoraIso,
    artigos,
  };
}

async function principal() {
  const args = process.argv.slice(2);
  let bytes;
  if (args[0] === "--arquivo") {
    bytes = readFileSync(args[1]);
  } else if (args[0] === "--baixar") {
    const r = await fetch(URL_LEI, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; ReformaContabil/1.0)", Accept: "text/html" },
    });
    if (!r.ok) throw new Error(`Planalto respondeu ${r.status}`);
    bytes = new Uint8Array(await r.arrayBuffer());
  } else {
    console.log("Uso: node scripts/converter-lei.js --baixar | --arquivo lcp214.htm");
    process.exit(1);
  }
  const html = new TextDecoder("windows-1252").decode(bytes);
  const dados = converterLei(html, new Date().toISOString().slice(0, 10));
  // Proteção: se o site mudou de formato, não grava um arquivo quebrado.
  if (dados.artigos.length < 400 || !dados.artigos.some((a) => a.n === "1")) {
    throw new Error(`Só ${dados.artigos.length} artigos lidos — formato do site mudou? Arquivo mantido.`);
  }
  const anexos = extrairAnexos(html, dados.artigos);
  if (anexos.length >= 10) {
    const destinoAnexos = new URL("../data/anexos-lc214.json", import.meta.url);
    let antes = null;
    try { antes = JSON.parse(readFileSync(destinoAnexos, "utf8")); } catch { /* primeira vez */ }
    if (!antes || JSON.stringify(antes.anexos) !== JSON.stringify(anexos)) {
      writeFileSync(destinoAnexos, JSON.stringify({ observacao: "Gerado por scripts/converter-lei.js — não edite.", url: URL_LEI, baixadoEm: dados.baixadoEm, anexos }));
      console.log(`Anexos com redução: ${anexos.length} gravados em data/anexos-lc214.json`);
    }
  }
  const destino = new URL("../data/lc214.json", import.meta.url);
  let anterior = null;
  try { anterior = JSON.parse(readFileSync(destino, "utf8")); } catch { /* primeira vez */ }
  if (anterior && JSON.stringify(anterior.artigos) === JSON.stringify(dados.artigos)) {
    console.log("LC 214/2025: texto oficial sem mudanças.");
    return;
  }
  writeFileSync(destino, JSON.stringify(dados));
  console.log(`LC 214/2025: ${dados.artigos.length} artigos gravados em data/lc214.json`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  principal().catch((e) => { console.error(e.message); process.exit(1); });
}
