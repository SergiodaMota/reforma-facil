import { test } from "node:test";
import assert from "node:assert/strict";
import { removerRiscados, paragrafosDoHtml, extrairArtigos, converterLei, codigosDoItem, extrairAnexos } from "../scripts/converter-lei.js";
import { buscarNaLei, trechoDaLei, buscarNosAnexos, cclasstribDoAnexo } from "../calculos.js";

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

test("anexos: códigos incluídos e exceções", () => {
  const c = codigosDoItem("Crustáceos (exceto lagostas) e moluscos: a) 0306.1 e 0306.3, exceto os da subposição 0306.11 e do código 0306.15.00; e b) 0307.31.00");
  const inc = c.filter((x) => !x.excluir).map((x) => x.c);
  const exc = c.filter((x) => x.excluir).map((x) => x.c);
  assert.deepEqual(inc, ["03061", "03063", "03073100"]);
  assert.deepEqual(exc, ["030611", "03061500"]);
  assert.deepEqual(codigosDoItem("Ensino Fundamental", "1.2201.20.00"), [{ tipo: "nbs", c: "122012000" }]);
  assert.deepEqual(codigosDoItem("Fertilizantes", "Capítulo 31 3824.99.77").map((x) => x.c), ["31", "38249977"]);
  assert.deepEqual(codigosDoItem("Eletrodiagnóstico, exceto 9018.12.10", "9018.19").map((x) => (x.excluir ? "-" : "+") + x.c), ["+901819", "-90181210"]);
});

test("anexos: tabela do HTML vira itens com redução e artigo", () => {
  const html = `<a name="anexo1">
  </a>ANEXO I</p><p>PRODUTOS SUBMETIDOS À REDUÇÃO A ZERO DAS ALÍQUOTAS</p>
  <table><tr><td>ITEM</td><td>DESCRIÇÃO</td></tr>
  <tr><td>1</td><td>Arroz das subposições 1006.20 e 1006.30 da NCM/SH</td></tr>
  <tr><td>2</td><td><span style="text-decoration: line-through">Antigo 0000.00</span>Manteiga do código 0405.10.00</td></tr></table>
  <a name="anexo14"></a>ANEXO XIV (Revogado pela Lei Complementar nº 227, de 2026)
  <a name="anexo16"></a>ANEXO XVI LIMITE INFERIOR`;
  const anexos = extrairAnexos(html, [{ n: "125", texto: "relacionados no Anexo I desta Lei" }]);
  assert.equal(anexos.length, 1);
  assert.equal(anexos[0].romano, "I");
  assert.equal(anexos[0].reducao, 100);
  assert.equal(anexos[0].artigo, "125");
  assert.deepEqual(anexos[0].itens.map((i) => i.texto), ["Arroz das subposições 1006.20 e 1006.30 da NCM/SH", "Manteiga do código 0405.10.00"]);
});

test("anexos: busca por NCM, NBS e palavra; exceção não aparece", () => {
  const anexos = [
    { romano: "I", reducao: 100, itens: [{ item: "1", texto: "Arroz", codigos: [{ tipo: "ncm", c: "100630" }] }] },
    { romano: "VII", reducao: 60, itens: [
      { item: "1", texto: "Crustáceos", codigos: [{ tipo: "ncm", c: "03061" }, { tipo: "ncm", c: "030611", excluir: true }] },
      { item: "15", texto: "Cereais do capítulo 10", codigos: [{ tipo: "ncm", c: "10" }] },
    ] },
    { romano: "III", reducao: 60, itens: [{ item: "1", texto: "Serviços cirúrgicos", codigos: [{ tipo: "nbs", c: "12301110" }] }] },
  ];
  const r = (q) => buscarNosAnexos(anexos, q).map((x) => `${x.anexo.romano}-${x.item.item}`);
  assert.deepEqual(r("1006.30.21"), ["I-1", "VII-15"]);  // o mais específico primeiro
  assert.deepEqual(r("0306.17.00"), ["VII-1"]);
  assert.deepEqual(r("0306.11.00"), []);                  // lagosta: exceção
  assert.deepEqual(r("1.2301.11.00"), ["III-1"]);
  assert.deepEqual(r("cirúrgicos"), ["III-1"]);
  assert.deepEqual(r("2203.00.00"), []);
  const tabela = [{ cclasstrib: "200003", descricao: "Alimentação humana (Anexo I)" }, { cclasstrib: "200004", descricao: "Dispositivos (Anexo XII)" }];
  assert.deepEqual(cclasstribDoAnexo(tabela, "I").map((x) => x.cclasstrib), ["200003"]);
  assert.deepEqual(cclasstribDoAnexo(tabela, "XII").map((x) => x.cclasstrib), ["200004"]);
});

test("anexos: arquivo real com os anexos de redução", async () => {
  const { readFile } = await import("node:fs/promises");
  const d = JSON.parse(await readFile(new URL("../data/anexos-lc214.json", import.meta.url)));
  assert.ok(d.anexos.length >= 12);
  const r = buscarNosAnexos(d.anexos, "1006.30.21");
  assert.equal(r[0].anexo.romano, "I");
  assert.equal(r[0].anexo.reducao, 100);
  assert.equal(buscarNosAnexos(d.anexos, "0306.11.00").length, 0);
});

test("lei: compara versões e registra o que mudou", async () => {
  const { compararLeis, registrarMudancas } = await import("../scripts/converter-lei.js");
  const antes = [
    { n: "1", contexto: "A", texto: "Art. 1º Texto.\nI - um;\nII - dois." },
    { n: "2", contexto: "A", texto: "Art. 2º Igual." },
    { n: "3", contexto: "A", texto: "Art. 3º Vai sair." },
  ];
  const depois = [
    { n: "1", contexto: "A", texto: "Art. 1º Texto.\nI - um;\nII - dois e meio." },
    { n: "2", contexto: "A", texto: "Art. 2º Igual." },
    { n: "2-A", contexto: "A", texto: "Art. 2º-A Novo." },
  ];
  const anexosA = [{ romano: "I", itens: [{ item: "1", texto: "Arroz" }] }];
  const anexosD = [{ romano: "I", itens: [{ item: "1", texto: "Arroz" }, { item: "2", texto: "Feijão" }] }];
  const m = compararLeis(antes, depois, anexosA, anexosD);
  assert.deepEqual(m.map((x) => `${x.n}:${x.tipo}`), ["1:alterado", "2-A:incluido", "3:removido", "Anexos:anexos"]);
  assert.deepEqual(m[0].saiu, ["II - dois."]);
  assert.deepEqual(m[0].entrou, ["II - dois e meio."]);
  assert.deepEqual(m[3].entrou, ["Anexo I, item 2: Feijão"]);
  assert.deepEqual(compararLeis(antes, antes), []);
  const h = registrarMudancas([{ data: "2026-01-01", n: "9" }], m.slice(0, 1), "2026-12-21", 2);
  assert.deepEqual(h.map((x) => `${x.data} ${x.n}`), ["2026-12-21 1", "2026-01-01 9"]);
});
