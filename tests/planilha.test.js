import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crc32, montarZip, nomeColuna, montarXlsx, montarAbasReforma, montarAbaHistorico } from "../planilha.js";
import { CONFIG } from "../config.js";

const texto = (s) => new TextEncoder().encode(s);
const lerJson = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"));

// Lê um ZIP sem compressão (o formato que montarZip gera) e devolve { nome: texto }.
function lerZip(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dec = new TextDecoder();
  const arquivos = {};
  let pos = 0;
  while (dv.getUint32(pos, true) === 0x04034b50) {
    const crc = dv.getUint32(pos + 14, true);
    const tam = dv.getUint32(pos + 18, true);
    const nlen = dv.getUint16(pos + 26, true);
    const nome = dec.decode(bytes.subarray(pos + 30, pos + 30 + nlen));
    const dados = bytes.subarray(pos + 30 + nlen, pos + 30 + nlen + tam);
    assert.equal(crc32(dados), crc, `CRC de ${nome}`);
    arquivos[nome] = dec.decode(dados);
    pos += 30 + nlen + tam;
  }
  return arquivos;
}

test("crc32 confere com o valor padrão", () => {
  assert.equal(crc32(texto("123456789")).toString(16), "cbf43926");
  assert.equal(crc32(new Uint8Array(0)), 0);
});

test("zip guarda os arquivos e termina com o diretório central", () => {
  const zip = montarZip([{ nome: "a.txt", dados: "olá" }, { nome: "b/c.txt", dados: "x" }]);
  const lido = lerZip(zip);
  assert.deepEqual(lido, { "a.txt": "olá", "b/c.txt": "x" });
  const dv = new DataView(zip.buffer);
  assert.equal(dv.getUint32(zip.length - 22, true), 0x06054b50);
  assert.equal(dv.getUint16(zip.length - 12, true), 2);
});

test("nome das colunas do Excel", () => {
  assert.equal(nomeColuna(0), "A");
  assert.equal(nomeColuna(25), "Z");
  assert.equal(nomeColuna(26), "AA");
  assert.equal(nomeColuna(701), "ZZ");
});

test("xlsx tem as partes obrigatórias, escapa texto e cria links", () => {
  const xlsx = montarXlsx([{ nome: "Teste: 1/2", linhas: [["Nome", "Valor"], ["A & B <c>", 1.5], ["Site", { v: "Abrir", link: "https://www.gov.br/?a=1&b=2" }]], linhaCabecalho: 0 }]);
  const arq = lerZip(xlsx);
  for (const parte of ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/_rels/sheet1.xml.rels"]) {
    assert.ok(arq[parte], `falta ${parte}`);
  }
  assert.ok(arq["xl/workbook.xml"].includes('name="Teste  1 2"'));
  const folha = arq["xl/worksheets/sheet1.xml"];
  assert.ok(folha.includes("A &amp; B &lt;c&gt;"));
  assert.ok(folha.includes('<c r="B2" s="0"><v>1.5</v></c>'));
  assert.ok(folha.includes('<hyperlink ref="B3" r:id="rId1"/>'));
  assert.ok(folha.includes('<autoFilter ref="A1:B3"/>'));
  assert.ok(arq["xl/worksheets/_rels/sheet1.xml.rels"].includes('Target="https://www.gov.br/?a=1&amp;b=2" TargetMode="External"'));
});

test("planilha da reforma traz todas as abas com os dados oficiais", () => {
  const codigos = lerJson("cclasstrib.json");
  const novidades = lerJson("novidades.json");
  const abas = montarAbasReforma({
    config: CONFIG, codigos, novidades, vigia: lerJson("vigia.json"), status: lerJson("status.json"),
    hojeIso: "2026-12-20", licenciado: "Escritório Teste",
  });
  assert.deepEqual(abas.map((a) => a.nome), ["Resumo", "Alíquotas", "Prazos", "Novidades", "Códigos cClassTrib", "Links oficiais"]);
  const aba = (n) => abas.find((a) => a.nome === n).linhas;
  assert.equal(aba("Códigos cClassTrib").filter((l) => /^\d{6}$/.test(l[1])).length, codigos.itens.length);
  assert.equal(aba("Novidades").length - 1, novidades.itens.length);
  assert.deepEqual(aba("Alíquotas")[1][1], { v: CONFIG.cbs, estilo: "percentual" });
  assert.equal(aba("Prazos")[1][1], 12); // 20/12/2026 → 01/01/2027
  assert.ok(aba("Resumo")[1][0].includes("Escritório Teste"));
  // gera um arquivo válido
  const arq = lerZip(montarXlsx(abas));
  assert.equal(Object.keys(arq).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).length, 6);
});

test("planilha funciona mesmo sem internet (sem os arquivos de dados)", () => {
  const abas = montarAbasReforma({ config: CONFIG, hojeIso: "2026-12-20" });
  assert.equal(abas.length, 6);
  assert.ok(montarXlsx(abas).length > 1000);
});

test("aba do histórico de preços: números em moeda e percentual", () => {
  const aba = montarAbaHistorico([
    { em: new Date(2026, 11, 20, 10).getTime(), item: "Consulta", regime: "real", descReducao: "Redução de 60%", precoAtual: 200, precoNovo: 189.12 },
    { em: new Date(2026, 11, 19, 10).getTime(), item: "", regime: "presumido", precoAtual: 50, precoNovo: 52 },
    { precoAtual: 0, precoNovo: 0 },
  ]);
  assert.equal(aba.linhas.length, 3);
  assert.deepEqual(aba.linhas[1].slice(0, 4), ["20/12/2026", "Consulta", "Lucro Real", "Redução de 60%"]);
  assert.deepEqual(aba.linhas[1][4], { v: 200, estilo: "moeda" });
  assert.equal(aba.linhas[2][3], "Nenhuma");
  assert.ok(Math.abs(aba.linhas[2][6].v - 0.04) < 1e-12);
  const bytes = montarXlsx([aba]);
  const texto = new TextDecoder().decode(bytes);
  assert.match(texto, /formatCode="&quot;R\$&quot; #,##0\.00"/);
  assert.match(texto, /<c r="E2" s="6"><v>200<\/v><\/c>/);
});
