// Reforma Contábil — planilha Excel (.xlsx) montada no próprio aparelho, sem biblioteca.
// Funções puras: rodam no navegador e no Node (testes).

// ---------- ZIP (sem compressão) ----------
const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABELA_CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function montarZip(arquivos) {
  const enc = new TextEncoder();
  const partes = [];
  const central = [];
  let offset = 0;
  // Data fixa 01/01/2027 00:00 no formato DOS (o conteúdo é o que importa).
  const hora = 0;
  const data = ((2027 - 1980) << 9) | (1 << 5) | 1;
  for (const arq of arquivos) {
    const nome = enc.encode(arq.nome);
    const dados = typeof arq.dados === "string" ? enc.encode(arq.dados) : arq.dados;
    const crc = crc32(dados);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // nomes em UTF-8
    local.setUint16(8, 0, true); // sem compressão
    local.setUint16(10, hora, true);
    local.setUint16(12, data, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, dados.length, true);
    local.setUint32(22, dados.length, true);
    local.setUint16(26, nome.length, true);
    local.setUint16(28, 0, true);
    partes.push(new Uint8Array(local.buffer), nome, dados);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true);
    cd.setUint16(12, hora, true);
    cd.setUint16(14, data, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, dados.length, true);
    cd.setUint32(24, dados.length, true);
    cd.setUint16(28, nome.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), nome);
    offset += 30 + nome.length + dados.length;
  }
  const tamanhoCentral = central.reduce((s, p) => s + p.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, arquivos.length, true);
  fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamanhoCentral, true);
  fim.setUint32(16, offset, true);
  const todas = [...partes, ...central, new Uint8Array(fim.buffer)];
  const saida = new Uint8Array(todas.reduce((s, p) => s + p.length, 0));
  let pos = 0;
  for (const p of todas) { saida.set(p, pos); pos += p.length; }
  return saida;
}

// ---------- XLSX ----------
function xml(texto) {
  return String(texto)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function nomeColuna(i) {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

// Estilos: 0 normal · 1 título · 2 cabeçalho · 3 percentual · 4 link · 5 texto quebrando linha
const ESTILO = { normal: 0, titulo: 1, cabecalho: 2, percentual: 3, link: 4, quebra: 5, moeda: 6 };

const ESTILOS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="0.00%"/><numFmt numFmtId="165" formatCode="&quot;R$&quot; #,##0.00"/></numFmts>
<fonts count="4">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="14"/><color rgb="FF111111"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
<font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font>
</fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF111111"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

// Uma célula pode ser: texto, número, null, ou { v, estilo, link }.
function celulaXml(c, ref, estiloPadrao, links) {
  if (c === null || c === undefined || c === "") return "";
  const obj = typeof c === "object" ? c : { v: c };
  const s = ESTILO[obj.estilo] ?? estiloPadrao;
  if (obj.link) {
    links.push({ ref, url: obj.link });
    return `<c r="${ref}" s="${ESTILO.link}" t="inlineStr"><is><t xml:space="preserve">${xml(obj.v ?? obj.link)}</t></is></c>`;
  }
  if (typeof obj.v === "number" && Number.isFinite(obj.v)) return `<c r="${ref}" s="${s}"><v>${obj.v}</v></c>`;
  return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(obj.v)}</t></is></c>`;
}

// Devolve { xml, rels } — rels só existe quando a aba tem links.
function abaXml(aba) {
  const links = [];
  const { linhas, larguras = [], linhaCabecalho = null, quebrar = [] } = aba;
  const cols = larguras.length
    ? `<cols>${larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
    : "";
  const congelar = linhaCabecalho !== null
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${linhaCabecalho + 1}" topLeftCell="A${linhaCabecalho + 2}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;
  const corpo = linhas.map((linha, r) => {
    const cabecalho = r === linhaCabecalho;
    const celulas = linha.map((c, i) => {
      const padrao = cabecalho ? ESTILO.cabecalho : quebrar.includes(i) ? ESTILO.quebra : ESTILO.normal;
      return celulaXml(c, `${nomeColuna(i)}${r + 1}`, padrao, links);
    }).join("");
    return `<row r="${r + 1}">${celulas}</row>`;
  }).join("");
  const largura = Math.max(1, ...linhas.map((l) => l.length));
  const filtro = linhaCabecalho !== null && linhas.length > linhaCabecalho + 1
    ? `<autoFilter ref="A${linhaCabecalho + 1}:${nomeColuna(largura - 1)}${linhas.length}"/>`
    : "";
  const hiper = links.length
    ? `<hyperlinks>${links.map((l, i) => `<hyperlink ref="${l.ref}" r:id="rId${i + 1}"/>`).join("")}</hyperlinks>`
    : "";
  const rels = links.length
    ? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${links.map((l, i) =>
      `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xml(l.url)}" TargetMode="External"/>`).join("")}</Relationships>`
    : null;
  return {
    xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${congelar}${cols}<sheetData>${corpo}</sheetData>${filtro}${hiper}</worksheet>`,
    rels,
  };
}

function nomeAba(nome) {
  return String(nome).replace(/[[\]:*?/\\]/g, " ").slice(0, 31);
}

export function montarXlsx(abas) {
  const arquivos = [
    {
      nome: "[Content_Types].xml",
      dados: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("\n")}
</Types>`,
    },
    {
      nome: "_rels/.rels",
      dados: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    },
    {
      nome: "xl/workbook.xml",
      dados: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${abas.map((a, i) => `<sheet name="${xml(nomeAba(a.nome))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>
<definedNames>${abas.map((a, i) => {
        if (a.linhaCabecalho === null || a.linhaCabecalho === undefined || a.linhas.length <= a.linhaCabecalho + 1) return "";
        const largura = Math.max(1, ...a.linhas.map((l) => l.length));
        return `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xml(nomeAba(a.nome).replace(/'/g, "''"))}'!$A$${a.linhaCabecalho + 1}:$${nomeColuna(largura - 1)}$${a.linhas.length}</definedName>`;
      }).join("")}</definedNames>
</workbook>`,
    },
    {
      nome: "xl/_rels/workbook.xml.rels",
      dados: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("\n")}
<Relationship Id="rId${abas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
    },
    { nome: "xl/styles.xml", dados: ESTILOS_XML },
  ];
  abas.forEach((a, i) => {
    const { xml: folha, rels } = abaXml(a);
    arquivos.push({ nome: `xl/worksheets/sheet${i + 1}.xml`, dados: folha });
    if (rels) arquivos.push({ nome: `xl/worksheets/_rels/sheet${i + 1}.xml.rels`, dados: rels });
  });
  return montarZip(arquivos);
}

// ---------- Conteúdo da planilha da reforma ----------
function dataBr(iso) {
  const [a, m, d] = String(iso || "").split("-");
  return a && m && d ? `${d}/${m}/${a}` : String(iso || "");
}

function diasEntre(deIso, ateIso) {
  const [a1, m1, d1] = deIso.split("-").map(Number);
  const [a2, m2, d2] = ateIso.split("-").map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 864e5);
}

export function montarAbasReforma({ config, codigos = null, novidades = null, vigia = null, status = null, hojeIso, licenciado = "" }) {
  const itensNov = (novidades?.itens || []).filter((n) => /^https:\/\//.test(n.link));
  const itensCod = codigos?.itens || [];
  const prazos = [...(config.prazos || [])].sort((a, b) => a.data.localeCompare(b.data));
  const proximos = prazos.filter((p) => diasEntre(hojeIso, p.data) >= 0);
  const atencao = itensNov.filter((n) => n.importante);
  const pct = (v) => ({ v, estilo: "percentual" });

  const resumo = [
    [{ v: "Reforma Tributária — planilha completa", estilo: "titulo" }],
    [`Gerada em ${dataBr(hojeIso)} pelo Reforma Contábil${licenciado ? ` · Licenciado para ${licenciado}` : ""}`],
    [status?.conferidoEm ? `Dados oficiais conferidos automaticamente em ${dataBr(status.conferidoEm)} (Receita Federal, Fazenda e Senado).` : "Dados oficiais coletados automaticamente (Receita Federal, Fazenda e Senado)."],
    [`Regras de ${config.versaoRegras}. Ferramenta de apoio: confira na legislação antes de usar.`],
    [],
    ["O que tem em cada aba", "Itens"],
    ["Alíquotas — CBS, IBS, PIS/Cofins e crédito do estoque", 7],
    ["Prazos — datas da transição até 2033", prazos.length],
    ["Novidades — notícias oficiais da reforma, com link", itensNov.length],
    ["Códigos — tabela cClassTrib oficial (CST, redução, fundamento legal)", itensCod.length],
    ["Links — sites oficiais", (config.links || []).length],
    [],
  ];
  if (atencao.length) {
    resumo.push([{ v: "Atenção", estilo: "titulo" }]);
    for (const n of atencao.slice(0, 5)) resumo.push([{ v: `${dataBr(n.data)} — ${n.titulo}`, link: n.link }]);
    resumo.push([]);
  }
  if (proximos.length) {
    resumo.push([{ v: "Próximos prazos", estilo: "titulo" }]);
    for (const p of proximos.slice(0, 3)) resumo.push([`${dataBr(p.data)} — ${p.texto}`, `faltam ${diasEntre(hojeIso, p.data)} dias`]);
  }

  const aliquotas = [
    ["Item", "Valor", "Observação"],
    ["CBS a partir de 01/01/2027", pct(config.cbs), "Alíquota usada nos cálculos do app"],
    ["IBS em 2027 (teste)", pct(config.ibs), "Alíquota usada nos cálculos do app"],
    ["PIS/Cofins — Lucro Real (até 31/12/2026)", pct(config.pisCofins.real), "Não cumulativo"],
    ["PIS/Cofins — Lucro Presumido (até 31/12/2026)", pct(config.pisCofins.presumido), "Cumulativo"],
    ["Crédito presumido de CBS sobre o estoque", pct(config.creditoEstoque), `Estoque de ${config.dataBaseEstoque}; LC 214/2025, art. 381`],
    ["Parcelas do crédito do estoque", config.parcelasCreditoEstoque, "Parcelas mensais iguais"],
    ["Prazo para apropriar o crédito do estoque", config.prazoCreditoEstoque, "Confira no regulamento"],
  ];
  const lidos = Object.entries(vigia?.valores || {});
  if (lidos.length) {
    aliquotas.push([], [{ v: "Leitura automática da Calculadora de Tributos da Receita", estilo: "titulo" }]);
    aliquotas.push(["Item", "Valor lido", "Observação"]);
    for (const [k, v] of lidos) aliquotas.push([k, typeof v === "number" ? v : String(v), "A Calculadora pode estar atrás da lei; o app avisa quando muda"]);
  }

  const abaPrazos = [["Data", "Faltam (dias)", "O que acontece"]];
  for (const p of prazos) {
    const d = diasEntre(hojeIso, p.data);
    abaPrazos.push([dataBr(p.data), d >= 0 ? d : "já passou", p.texto]);
  }

  const abaNovidades = [["Data", "Fonte", "Atenção", "Título", "Link"]];
  for (const n of itensNov) abaNovidades.push([dataBr(n.data), n.fonte || "", n.importante ? "SIM" : "", n.titulo, { v: "Abrir", link: n.link }]);

  const abaCodigos = [["CST", "cClassTrib", "Descrição", "Redução", "Redução IBS (%)", "Redução CBS (%)", "Fundamento legal"]];
  for (const c of itensCod) abaCodigos.push([c.cst, c.cclasstrib, c.descricao, c.reducao || "", Number(c.pRedIBS) || 0, Number(c.pRedCBS) || 0, c.fundamento || ""]);
  if (codigos?.versao) abaCodigos.push([], [`Fonte: ${codigos.versao}`]);

  const abaLinks = [["Site", "Link"]];
  for (const l of config.links || []) if (/^https:\/\//.test(l.url)) abaLinks.push([l.nome, { v: l.url, link: l.url }]);

  return [
    { nome: "Resumo", linhas: resumo, larguras: [95, 16] },
    { nome: "Alíquotas", linhas: aliquotas, larguras: [52, 14, 60], linhaCabecalho: 0 },
    { nome: "Prazos", linhas: abaPrazos, larguras: [12, 14, 90], linhaCabecalho: 0, quebrar: [2] },
    { nome: "Novidades", linhas: abaNovidades, larguras: [12, 22, 9, 100, 9], linhaCabecalho: 0, quebrar: [3] },
    { nome: "Códigos cClassTrib", linhas: abaCodigos, larguras: [7, 11, 70, 22, 10, 10, 40], linhaCabecalho: 0, quebrar: [2, 6] },
    { nome: "Links oficiais", linhas: abaLinks, larguras: [50, 90], linhaCabecalho: 0 },
  ];
}

// Histórico do Preço novo → uma aba de planilha (valores numéricos, prontos para somar e filtrar).
export function montarAbaHistorico(historico, nomesRegime = { real: "Lucro Real", presumido: "Presumido" }) {
  const p2 = (n) => String(n).padStart(2, "0");
  const data = (ms) => { const d = new Date(ms); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`; };
  const linhas = [["Data", "Produto/serviço", "Regime", "Redução", "Preço atual", "Preço novo", "Diferença"]];
  for (const e of Array.isArray(historico) ? historico : []) {
    if (!e || !(e.precoAtual > 0)) continue;
    linhas.push([
      Number.isFinite(e.em) ? data(e.em) : "",
      e.item || "",
      nomesRegime[e.regime] || "",
      e.descReducao || "Nenhuma",
      { v: e.precoAtual, estilo: "moeda" },
      { v: e.precoNovo, estilo: "moeda" },
      { v: e.precoNovo / e.precoAtual - 1, estilo: "percentual" },
    ]);
  }
  return { nome: "Histórico de preços", linhas, larguras: [12, 36, 14, 34, 14, 14, 12], linhaCabecalho: 0 };
}

// ---------- Leitura de planilha do cliente (XLSX ou CSV), sem bibliotecas ----------
async function descompactar(bytes, metodo) {
  if (metodo === 0) return bytes;
  if (metodo !== 8) throw new Error("Compactação não suportada.");
  const fluxo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

/** Lê os arquivos de um ZIP: { nome → Uint8Array }. Só os nomes pedidos em `quais` (função). */
export async function lerZip(bytes, quais = () => true) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let fim = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  if (fim < 0) throw new Error("Arquivo não é um ZIP/XLSX.");
  const total = dv.getUint16(fim + 10, true);
  let p = dv.getUint32(fim + 16, true);
  const saida = {};
  const dec = new TextDecoder();
  for (let k = 0; k < total; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const metodo = dv.getUint16(p + 10, true);
    const tam = dv.getUint32(p + 20, true);
    const nLen = dv.getUint16(p + 28, true), eLen = dv.getUint16(p + 30, true), cLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const nome = dec.decode(b.subarray(p + 46, p + 46 + nLen));
    if (quais(nome)) {
      const ini = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      saida[nome] = await descompactar(b.subarray(ini, ini + tam), metodo);
    }
    p += 46 + nLen + eLen + cLen;
  }
  return saida;
}

const desescapar = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
  if (e[0] === "#") return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[e.toLowerCase()];
});
const textoDe = (xmlTrecho) => desescapar((xmlTrecho.match(/<(?:\w+:)?t(?:\s[^>]*)?>[\s\S]*?<\/(?:\w+:)?t>/g) || [])
  .map((t) => t.replace(/<[^>]+>/g, "")).join(""));

function colunaDe(ref) {
  const letras = String(ref).match(/^[A-Z]+/);
  if (!letras) return null;
  return [...letras[0]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
}

/** Primeira aba de um XLSX → linhas (arrays de texto). */
export async function lerXlsx(bytes) {
  const arq = await lerZip(bytes, (n) => /^xl\/(sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(n));
  const dec = new TextDecoder();
  const txt = (n) => (arq[n] ? dec.decode(arq[n]) : "");
  const compartilhados = (txt("xl/sharedStrings.xml").match(/<(?:\w+:)?si>[\s\S]*?<\/(?:\w+:)?si>/g) || []).map(textoDe);
  // Primeira aba pela ordem do workbook
  let alvo = Object.keys(arq).filter((n) => n.startsWith("xl/worksheets/")).sort()[0];
  const primeira = (txt("xl/workbook.xml").match(/<(?:\w+:)?sheet\s[^>]*r:id="([^"]+)"/) || [])[1];
  if (primeira) {
    const rel = txt("xl/_rels/workbook.xml.rels").match(new RegExp(`<Relationship[^>]*Id="${primeira}"[^>]*Target="([^"]+)"`))
      || txt("xl/_rels/workbook.xml.rels").match(new RegExp(`<Relationship[^>]*Target="([^"]+)"[^>]*Id="${primeira}"`));
    if (rel) { const n = "xl/" + rel[1].replace(/^\/?xl\//, "").replace(/^\//, ""); if (arq[n]) alvo = n; }
  }
  if (!alvo) throw new Error("Planilha sem abas.");
  const linhas = [];
  for (const row of txt(alvo).match(/<(?:\w+:)?row[\s>][\s\S]*?<\/(?:\w+:)?row>/g) || []) {
    const linha = [];
    let proxima = 0;
    for (const c of row.match(/<(?:\w+:)?c(?:\s[^>]*)?(?:\/>|>[\s\S]*?<\/(?:\w+:)?c>)/g) || []) {
      const attrs = c.match(/^<[^>]*>/)[0];
      const col = colunaDe((attrs.match(/\sr="([A-Z]+)\d*"/) || [])[1]) ?? proxima;
      const tipo = (attrs.match(/\st="([^"]+)"/) || [])[1];
      const v = (c.match(/<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/) || [])[1];
      let valor = "";
      if (tipo === "s") valor = compartilhados[Number(v)] ?? "";
      else if (tipo === "inlineStr") valor = textoDe(c);
      else if (v !== undefined) valor = desescapar(v);
      linha[col] = valor;
      proxima = col + 1;
    }
    linhas.push(Array.from(linha, (x) => x ?? ""));
  }
  return linhas;
}

/** Texto colado do Excel (tabulação) ou CSV (; ou ,) → linhas. */
export function lerTextoTabela(texto) {
  const t = String(texto || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const amostra = t.split("\n").slice(0, 20).join("\n");
  const sep = amostra.includes("\t") ? "\t" : (amostra.split(";").length >= amostra.split(",").length ? ";" : ",");
  const linhas = [];
  let linha = [], campo = "", aspas = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (aspas) {
      if (ch === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') aspas = false;
      else campo += ch;
    } else if (ch === '"' && campo === "") aspas = true;
    else if (ch === sep) { linha.push(campo); campo = ""; }
    else if (ch === "\n") { linha.push(campo); linhas.push(linha); linha = []; campo = ""; }
    else campo += ch;
  }
  if (campo !== "" || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas.filter((l) => l.some((c) => String(c).trim()));
}

/** Aba com a classificação do NCM em lote (saída de classificarLote). */
export function abaLoteNcm(itens) {
  const linhas = [["Linha", "NCM", "Produto", "Situação", "Anexo", "Item", "Artigo", "cClassTrib", "Observação"]];
  for (const x of itens) {
    const ncm = x.ncm.length === 8 ? `${x.ncm.slice(0, 4)}.${x.ncm.slice(4, 6)}.${x.ncm.slice(6)}` : x.ncm;
    const obs = [x.ressalva ? "Confira as condições do item no anexo" : "", x.outros.length ? `Também aparece no Anexo ${x.outros.join(", ")}` : ""].filter(Boolean).join(". ");
    linhas.push([
      x.linha, ncm, x.descricao,
      x.reducao === 100 ? "Alíquota zero" : x.reducao ? `Redução de ${x.reducao}%` : "Alíquota cheia (não está nos anexos)",
      x.anexo, x.item, x.artigo ? `Art. ${x.artigo}` : "", x.cclasstrib.join(", ") || (x.reducao ? "" : "000001"),
      { v: obs, estilo: "quebra" },
    ]);
  }
  return { nome: "NCM em lote", linhas, larguras: [7, 12, 40, 30, 8, 6, 9, 16, 50], linhaCabecalho: 0 };
}

/** Aba da carteira de clientes (saída de resumoCarteira). */
export function abaCarteira(linhas) {
  const tab = [["Cliente", "Regime", "Diagnóstico", "Checklist", "Pendências", "Observação"]];
  for (const l of linhas) {
    tab.push([l.nome, l.regime, l.diagnostico ? "Feito" : "Falta", `${l.feitos} de ${l.total}`,
      { v: l.pendencias.join("; ") || "Nenhuma", estilo: "quebra" }, { v: l.obs, estilo: "quebra" }]);
  }
  return { nome: "Carteira de clientes", linhas: tab, larguras: [30, 18, 12, 12, 60, 40], linhaCabecalho: 0 };
}
