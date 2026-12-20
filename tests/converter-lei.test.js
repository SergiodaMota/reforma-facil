import { test } from "node:test";
import assert from "node:assert/strict";
import { removerRiscados, paragrafosDoHtml, extrairArtigos, converterLei } from "../scripts/converter-lei.js";
import { buscarNaLei, trechoDaLei } from "../calculos.js";

const HTML = `
<p align="center"><font>LIVRO I</font></p><p align="center">DO IBS E DA CBS</p>
<p align="center">CAPÍTULO I</p><p align="center">DISPOSIÇÕES PRELIMINARES</p>
<p><a name="art1"></a>Art. 1º Ficam instituídos o IBS e a CBS.</p>
<p><span style="font-family: Arial; text-decoration:line-through"><a name="art2"></a>Art. 2º Texto antigo <span>aninhado</span> revogado.</span></p>
<p><a name="art2"></a>Art. 2º Texto novo da neutralidade. (Redação dada pela Lei Complementar nº 227, de 2026) Produção  de efeitos</p>
<p>§ 1º Parágrafo do art. 2&ordm; com &quot;aspas&quot;.</p>
<p><strike>§ 2º Revogado riscado.</strike> (Revogado pela Lei Complementar nº 227, de 2026)</p>
<p align="center">Seção II</p><p align="center">Do Crédito Presumido</p>
<p>Art. 381. O contribuinte poderá apropriar crédito presumido sobre o estoque.</p>
<p>Art. 323-A. É assegurado o direito de consulta.</p>
<p>Brasília, 16 de janeiro de 2025.</p>
<p>Texto depois da assinatura</p>
<a name="anexo1"></a><p>ANEXO I lista enorme</p>`;

test("lei: remove texto riscado respeitando o aninhamento", () => {
  const h = removerRiscados('<p>a<span style="text-decoration: line-through">x<span>y</span>z</span>b</p>');
  assert.equal(h, "<p>ab</p>");
});

test("lei: artigos, contexto, versões novas e fim do texto", () => {
  const artigos = extrairArtigos(paragrafosDoHtml(HTML));
  assert.deepEqual(artigos.map((a) => a.n), ["1", "2", "381", "323-A"]);
  assert.equal(artigos[0].contexto, "LIVRO I — DO IBS E DA CBS › CAPÍTULO I — DISPOSIÇÕES PRELIMINARES");
  assert.match(artigos[1].texto, /^Art\. 2º Texto novo/);
  assert.doesNotMatch(artigos[1].texto, /antigo|Revogado riscado|Produção/);
  assert.match(artigos[1].texto, /§ 1º Parágrafo do art\. 2º com "aspas"\./);
  assert.match(artigos[1].texto, /\(Revogado pela Lei Complementar nº 227, de 2026\)/);
  assert.match(artigos[2].contexto, /Seção II — Do Crédito Presumido$/);
  assert.doesNotMatch(artigos.at(-1).texto, /Brasília|assinatura|ANEXO/);
  const d = converterLei(HTML, "2026-12-20");
  assert.equal(d.baixadoEm, "2026-12-20");
  assert.equal(d.artigos.length, 4);
});

test("lei: busca por número e por palavras, com trecho", () => {
  const artigos = extrairArtigos(paragrafosDoHtml(HTML));
  assert.deepEqual(buscarNaLei(artigos, "381").map((a) => a.n), ["381"]);
  assert.deepEqual(buscarNaLei(artigos, "art. 323-a").map((a) => a.n), ["323-A"]);
  assert.deepEqual(buscarNaLei(artigos, "Art 1º").map((a) => a.n), ["1"]);
  assert.deepEqual(buscarNaLei(artigos, "999"), []);
  assert.deepEqual(buscarNaLei(artigos, "crédito presumido estoque").map((a) => a.n), ["381"]);
  assert.deepEqual(buscarNaLei(artigos, "neutralidade").map((a) => a.n), ["2"]);
  assert.deepEqual(buscarNaLei(artigos, "apropriar credito").map((a) => a.n), ["381"]);
  assert.deepEqual(buscarNaLei(artigos, "estoque inexistente"), []);
  assert.match(trechoDaLei("a".repeat(300) + " crédito presumido " + "b".repeat(300), "credito", 100), /^…crédito presumido b+…$/);
});

test("lei: arquivo real tem os artigos principais", async () => {
  const { readFile } = await import("node:fs/promises");
  const d = JSON.parse(await readFile(new URL("../data/lc214.json", import.meta.url)));
  assert.ok(d.artigos.length >= 500);
  for (const n of ["1", "381", "544"]) assert.ok(d.artigos.some((a) => a.n === n), n);
  const nums = d.artigos.map((a) => a.n);
  assert.equal(new Set(nums).size, nums.length, "artigo repetido");
});
