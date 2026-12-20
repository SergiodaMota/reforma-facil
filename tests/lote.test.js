import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lerXlsx, lerTextoTabela, montarXlsx, abaLoteNcm } from "../planilha.js";
import { classificarLote, ncmDaCelula } from "../calculos.js";

const anexos = JSON.parse(readFileSync(new URL("../data/anexos-lc214.json", import.meta.url), "utf8")).anexos;
const tabela = JSON.parse(readFileSync(new URL("../data/cclasstrib.json", import.meta.url), "utf8")).itens;

test("lote: lê XLSX compactado do Excel (texto compartilhado, rich text, inlineStr)", async () => {
  const linhas = await lerXlsx(readFileSync(new URL("./fixtures/produtos.xlsx", import.meta.url)));
  assert.deepEqual(linhas[0], ["Código", "Descrição", "NCM"]);
  assert.deepEqual(linhas[1], ["1", "Arroz & feijão", "10063021"]);
  assert.equal(linhas[2][1], "Ovos brancos");
  assert.deepEqual(linhas[3], ["", "Parafuso", "7318.15.00"]);
});

test("lote: lê o XLSX que o próprio app gera (sem compactação)", async () => {
  const bytes = montarXlsx([{ nome: "A", linhas: [["NCM", "Produto"], ["0407.21.00", "Ovos"]] }]);
  assert.deepEqual(await lerXlsx(bytes), [["NCM", "Produto"], ["0407.21.00", "Ovos"]]);
});

test("lote: texto colado do Excel e CSV com aspas", () => {
  assert.deepEqual(lerTextoTabela("Arroz\t1006.30.21\r\nSabão\t3401.11.90\n"), [["Arroz", "1006.30.21"], ["Sabão", "3401.11.90"]]);
  assert.deepEqual(lerTextoTabela('"Feijão; carioca";0713.33.19\n'), [["Feijão; carioca", "0713.33.19"]]);
});

test("lote: NCM com zero perdido e classificação", async () => {
  assert.equal(ncmDaCelula("4072100"), "04072100");
  assert.equal(ncmDaCelula("123"), null);
  const linhas = await lerXlsx(readFileSync(new URL("./fixtures/produtos.xlsx", import.meta.url)));
  const { itens, resumo } = classificarLote(linhas, anexos, tabela);
  assert.equal(resumo.total, 3);
  assert.equal(resumo.semNcm, 1);
  assert.equal(itens[0].anexo, "I");
  assert.deepEqual(itens[0].outros, ["VII"]);
  assert.equal(itens[0].cclasstrib[0], "200003");
  assert.equal(itens[1].anexo, "XV");
  assert.equal(itens[2].reducao, 0);
  assert.equal(resumo.zero, 2);
  const aba = abaLoteNcm(itens);
  assert.equal(aba.linhas[1][1], "1006.30.21");
  assert.match(aba.linhas[3][3], /Alíquota cheia/);
});
