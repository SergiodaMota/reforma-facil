import { test } from "node:test";
import assert from "node:assert/strict";
import { interpretarPedido, textoPrazos, acharMensagem, termoDoGlossario, limparPergunta } from "../calculos.js";

const tipo = (q) => interpretarPedido(q).tipo;

test("assistente: artigo da lei", () => {
  assert.deepEqual(interpretarPedido("Art. 381"), { tipo: "artigo", numero: "381" });
  assert.equal(interpretarPedido("me mostra o artigo 47").numero, "47");
});

test("assistente: preço com regime e redução", () => {
  assert.deepEqual(interpretarPedido("preço 100 presumido"), { tipo: "preco", valor: 100, regime: "presumido", reducao: 0 });
  const r = interpretarPedido("quanto fica R$ 1.234,56 com redução de 60%");
  assert.equal(r.valor, 1234.56);
  assert.equal(r.regime, "real");
  assert.equal(r.reducao, 60);
  assert.equal(interpretarPedido("converter preço 50 alíquota zero").reducao, 100);
  assert.equal(tipo("lista de preços"), "ir");
});

test("assistente: NCM, NBS e cClassTrib", () => {
  assert.deepEqual(interpretarPedido("qual o NCM 0402.10.10"), { tipo: "ncm", termo: "0402.10.10" });
  assert.equal(interpretarPedido("10063021").termo, "10063021");
  assert.deepEqual(interpretarPedido("ncm leite"), { tipo: "ncm", termo: "leite" });
  assert.equal(tipo("NBS 1.0101 serviço"), "nbs");
  assert.deepEqual(interpretarPedido("cClassTrib de remédio"), { tipo: "codigo", termo: "remedio" });
  assert.equal(interpretarPedido("cst 200").termo, "200");
  assert.equal(interpretarPedido("000001").tipo, "codigo");
});

test("assistente: prazos, mensagens, novidades e telas", () => {
  assert.equal(tipo("quando começa a CBS"), "prazos");
  assert.equal(tipo("novidades"), "novidades");
  assert.equal(interpretarPedido("mensagem do inventário").termo, "inventario");
  assert.deepEqual(interpretarPedido("conferir xml"), { tipo: "ir", tela: "xml" });
  assert.equal(interpretarPedido("vale a pena sair do simples?").tela, "simples");
  assert.equal(interpretarPedido("planilha de produtos").tela, "ncm-lote");
  assert.equal(interpretarPedido("lista das empresas").tipo, "busca"); // "das" não é DAS do Simples
});

test("assistente: definição e busca geral", () => {
  const d = interpretarPedido("o que é split payment");
  assert.equal(d.tipo, "definicao");
  assert.equal(d.glossario[0], "Split payment");
  assert.equal(tipo("cashback"), "definicao");
  const b = interpretarPedido("crédito presumido produtor rural");
  assert.equal(b.tipo, "busca");
  assert.equal(b.termo, "credito presumido produtor rural");
  assert.equal(tipo(""), "vazio");
  assert.equal(limparPergunta("Qual é o prazo para o crédito?"), "prazo credito");
});

test("assistente: apoio (prazos, mensagem, glossário)", () => {
  const [p] = textoPrazos([{ data: "2027-01-01", texto: "CBS" }], "2026-12-20");
  assert.equal(p.quando, "faltam 12 dias");
  assert.equal(p.data, "01/01/2027");
  assert.equal(textoPrazos([{ data: "2026-01-01", texto: "x" }], "2026-12-20")[0].quando, "já começou");
  assert.match(acharMensagem("inventario").titulo, /invent/i);
  assert.equal(acharMensagem("xyzzy"), null);
  assert.equal(termoDoGlossario("e o IBS?")[0], "IBS");
  assert.equal(termoDoGlossario("crédito do estoque")[0], "Crédito do estoque");
});
