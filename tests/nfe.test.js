import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lerNfe, conferirNfe, abaConferencia, aliquotasDoAno } from "../nfe.js";

const xml = readFileSync(new URL("./fixtures/nfe-exemplo.xml", import.meta.url), "utf8");
const tabela = JSON.parse(readFileSync(new URL("../data/cclasstrib.json", import.meta.url), "utf8")).itens;
const anexos = JSON.parse(readFileSync(new URL("../data/anexos-lc214.json", import.meta.url), "utf8")).anexos;

test("nfe: lê cabeçalho, itens e grupo IBS/CBS", () => {
  const n = lerNfe(xml);
  assert.equal(n.ok, true);
  assert.equal(n.chave.length, 44);
  assert.equal(n.numero, "1234");
  assert.equal(n.emissao, "2026-03-10");
  assert.equal(n.emitente.nome, "Mercado Exemplo & Cia");
  assert.equal(n.itens.length, 4);
  const sab = n.itens[1].ibscbs;
  assert.equal(sab.cclasstrib, "200034");
  assert.equal(sab.cbs.reducao, 60);
  assert.equal(sab.cbs.efetiva, 0.36);
  assert.equal(sab.ibsUf.valor, 0.02);
  assert.equal(n.itens[3].ibscbs, null);
});

test("nfe: XML que não é NF-e", () => {
  assert.equal(lerNfe("<cte></cte>").ok, false);
});

test("nfe: aponta redução do anexo, conta errada, código inexistente e grupo ausente", () => {
  const c = conferirNfe(lerNfe(xml), { tabela, anexos, cbs2027: 10.4 });
  const [arroz, sab, cerveja, parafuso] = c.itens;
  assert.match(arroz.alertas[0].texto, /Anexo I, item 1.*200003/);
  assert.equal(arroz.alertas[0].nivel, "aviso");
  assert.ok(sab.alertas.some((a) => a.nivel === "erro" && /R\$\s0,18/.test(a.texto)));
  assert.ok(sab.alertas.some((a) => /Anexo VII, mas o NCM/.test(a.texto)));
  assert.match(cerveja.alertas[0].texto, /não existe na tabela oficial/);
  assert.match(parafuso.alertas[0].texto, /Sem o grupo IBS\/CBS/);
  assert.equal(c.erros, 2);
});

test("nfe: nota certa não gera alerta; CST trocado e alíquota do ano são apontados", () => {
  const certo = xml.replace("<vCBS>0.30</vCBS>", "<vCBS>0.18</vCBS>").replace("<NCM>34011190</NCM>", "<NCM>04090000</NCM>");
  const c = conferirNfe(lerNfe(certo), { tabela, anexos });
  assert.deepEqual(c.itens[1].alertas, []);
  const cst = conferirNfe(lerNfe(certo.replace("<CST>200</CST>", "<CST>000</CST>")), { tabela, anexos });
  assert.match(cst.itens[1].alertas[0].texto, /CST 000 não combina/);
  const aliq = conferirNfe(lerNfe(xml.replace("<pCBS>0.9000</pCBS><vCBS>0.90</vCBS>", "<pCBS>0.8000</pCBS><vCBS>0.80</vCBS>")), { tabela, anexos });
  assert.ok(aliq.itens[0].alertas.some((a) => /CBS: alíquota de 0,8%.*0,9%/.test(a.texto)));
  assert.equal(aliquotasDoAno(2027, 10.4).ibsMun, 0.05);
});

test("nfe: aba da planilha tem uma linha por item", () => {
  const aba = abaConferencia([conferirNfe(lerNfe(xml), { tabela, anexos })]);
  assert.equal(aba.linhas.length, 5);
  assert.equal(aba.linhas[3][11], "Erro");
  assert.equal(aba.linhas[1][1], "10/03/2026");
});
