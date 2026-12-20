import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseValor, arredondar, formatarMoeda, formatarPercentual,
  formatarMoedaComSinal, formatarPercentualComSinal,
  calcularPrecoNovo, lerListaEstoque, calcularCreditoEstoque,
  normalizarTexto, buscarCodigos, descreverReducao,
  lerListaPrecos, calcularListaPrecos, valorParcela, montarAgendaIcs, marcarNovidades, avisoVencimento, alternarFavorito, registrarHistorico, lerChecklistClientes, montarProposta, montarBackup, lerBackup, MENSAGENS_CLIENTES, montarMensagem, resumoNovidades
} from "../calculos.js";
import { CONFIG } from "../config.js";

const r2 = (n) => arredondar(n, 2);

/* ---------------- Preço novo ---------------- */

const casosPreco = [
  // precoAtual, regime, liquido, cbs, ibs, precoNovo
  [100, "real", 90.75, 9.44, 0.09, 100.28],
  [100, "presumido", 96.35, 10.02, 0.10, 106.47],
  [1000, "real", 907.5, 94.38, 0.91, 1002.79],
  [0, "real", 0, 0, 0, 0]
];

for (const [preco, regime, liquido, cbs, ibs, novo] of casosPreco) {
  test(`preço novo: ${preco} (${regime}) → ${novo}`, () => {
    const r = calcularPrecoNovo(preco, regime);
    assert.equal(r2(r.liquido), liquido);
    assert.equal(r2(r.cbs), cbs);
    assert.equal(r2(r.ibs), ibs);
    assert.equal(r2(r.precoNovo), novo);
  });
}

test("preço novo: diferença de 100,00 no Lucro Real", () => {
  const r = calcularPrecoNovo(100, "real");
  assert.equal(formatarMoedaComSinal(r.diferenca), "+ R$ 0,28");
  assert.equal(formatarPercentualComSinal(r.diferencaPct), "+0,28%");
});

test("preço novo: preço zero não divide por zero", () => {
  const r = calcularPrecoNovo(0, "real");
  assert.equal(r.diferencaPct, 0);
});

test("preço novo: alíquota de PIS/Cofins personalizada", () => {
  const r = calcularPrecoNovo(100, "real", { pisCofins: 0 });
  assert.equal(r2(r.liquido), 100);
  assert.equal(r2(r.precoNovo), 110.5);
});

test("preço novo: usa a config recebida (não fixa valores no código)", () => {
  const config = { ...CONFIG, cbs: 0.1, ibs: 0, pisCofins: { real: 0.1, presumido: 0 } };
  const r = calcularPrecoNovo(100, "real", { config });
  assert.equal(r2(r.precoNovo), 99);
});

/* ---------------- Crédito do estoque ---------------- */

test("crédito: marcados 1.000,00 e 500,00 (300,00 desmarcado) → base 1.500,00 e crédito 138,75", () => {
  const { itens } = lerListaEstoque(
    "Produto A\t1234.56.78\t1.000,00\nProduto B\t2345.67.89\t500,00\nProduto C\t3456.78.90\t300,00"
  );
  const r = calcularCreditoEstoque(itens, [0, 1]);
  assert.equal(r2(r.totalBase), 1500);
  assert.equal(r2(r.totalCredito), 138.75);
  assert.equal(r.qtdMarcados, 2);
  assert.equal(r.qtdValidos, 3);
  assert.equal(formatarMoeda(r.totalCredito), "R$ 138,75");
});

test("crédito: linha com valor 'abc' é ignorada e contada como erro", () => {
  const { itens } = lerListaEstoque(
    "Descrição;NCM;Valor total\nProduto A;1234;1.000,00\nProduto X;9999;abc\nProduto B;2345;500,00"
  );
  assert.equal(itens.length, 3);
  assert.equal(itens[1].erro !== null, true);
  // Mesmo marcando o item com erro, ele fica fora da soma.
  const r = calcularCreditoEstoque(itens, [0, 1, 2]);
  assert.equal(r.qtdErros, 1);
  assert.equal(r.qtdMarcados, 2);
  assert.equal(r2(r.totalBase), 1500);
  assert.equal(r2(r.totalCredito), 138.75);
});

test("crédito: detecta e ignora o cabeçalho", () => {
  const { itens, cabecalhoIgnorado } = lerListaEstoque("Descrição\tNCM\tValor\nItem\t1234\t10,00");
  assert.equal(cabecalhoIgnorado, true);
  assert.equal(itens.length, 1);
  assert.equal(itens[0].valor, 10);
});

test("crédito: sem cabeçalho, a primeira linha é dado", () => {
  const { itens, cabecalhoIgnorado } = lerListaEstoque("Item\t1234\t10,00\n");
  assert.equal(cabecalhoIgnorado, false);
  assert.equal(itens.length, 1);
});

test("crédito: CSV com ';', aspas, linhas em branco e R$", () => {
  const { itens } = lerListaEstoque('\uFEFF"Parafuso; inox";7318.15.00;"R$ 1.234,56"\r\n\r\nPorca;7318.16.00;10\r\n');
  assert.equal(itens.length, 2);
  assert.equal(itens[0].descricao, "Parafuso; inox");
  assert.equal(itens[0].valor, 1234.56);
  assert.equal(itens[1].valor, 10);
});

test("crédito: linha com colunas faltando é erro", () => {
  const { itens } = lerListaEstoque("Item\t1234\t10,00\nSó descrição");
  assert.equal(itens[1].erro !== null, true);
});

test("crédito: nada marcado → zero", () => {
  const { itens } = lerListaEstoque("A\t1\t100\nB\t2\t200");
  const r = calcularCreditoEstoque(itens, new Set());
  assert.equal(r.totalCredito, 0);
  assert.equal(r.qtdMarcados, 0);
});

/* ---------------- Parser de valores ---------------- */

test("parser: formatos brasileiros e internacionais", () => {
  assert.equal(parseValor("1.234,56"), 1234.56);
  assert.equal(parseValor("1234,56"), 1234.56);
  assert.equal(parseValor("1234.56"), 1234.56);
  assert.equal(parseValor("R$ 10,00"), 10);
  assert.equal(parseValor("R$\u00a01.000.000,00"), 1000000);
  assert.equal(parseValor("1,234.56"), 1234.56);
  assert.equal(parseValor("1.234"), 1234);
  assert.equal(parseValor("0,5"), 0.5);
  assert.equal(parseValor(",5"), 0.5);
  assert.equal(parseValor("-10,5"), -10.5);
  assert.equal(parseValor("  42 "), 42);
});

test("parser: entradas inválidas → NaN", () => {
  for (const v of ["", "abc", "12abc", "1,2,3x", ".", "R$", null, undefined, "1 2 3a"]) {
    assert.ok(Number.isNaN(parseValor(v)), `esperava NaN para ${JSON.stringify(v)}`);
  }
});

/* ---------------- Formatação ---------------- */

test("formatação de moeda", () => {
  assert.equal(formatarMoeda(1234.5), "R$ 1.234,50");
  assert.equal(formatarMoeda(0), "R$ 0,00");
  assert.equal(formatarMoeda(1002.7875), "R$ 1.002,79");
  assert.equal(formatarMoeda(1234567.891), "R$ 1.234.567,89");
  assert.equal(formatarMoeda(-5), "-R$ 5,00");
  assert.equal(formatarMoeda(NaN), "—");
});

test("arredondamento meio para cima", () => {
  assert.equal(arredondar(1.005, 2), 1.01);
  assert.equal(arredondar(0.125, 2), 0.13);
  assert.equal(arredondar(0.09075, 2), 0.09);
  assert.equal(arredondar(-1.005, 2), -1.01);
  assert.equal(Object.is(arredondar(-0.001, 2), -0), false);
});

test("formatação de percentual", () => {
  assert.equal(formatarPercentual(0.104), "10,4%");
  assert.equal(formatarPercentual(0.001), "0,1%");
  assert.equal(formatarPercentual(0.0925), "9,25%");
  assert.equal(formatarPercentual(0.1), "10%");
  assert.equal(formatarPercentual(0.0028, { fixo: true }), "0,28%");
});

/* ---------------- Busca de códigos ---------------- */

const tabela = [
  { cst: "000", cclasstrib: "000001", descricao: "Situações tributadas integralmente pelo IBS e CBS." },
  { cst: "200", cclasstrib: "200003", descricao: "Vendas de produtos destinados à alimentação humana" },
  { cst: "200", cclasstrib: "200034", descricao: "Fornecimento de serviços de educação" },
  { cst: "410", cclasstrib: "410001", descricao: "Fornecimento de bonificações" }
];

test("busca: normaliza acento e maiúsculas", () => {
  assert.equal(normalizarTexto("  ALIMENTAÇÃO   Humana "), "alimentacao humana");
});

test("busca por palavras: todas precisam aparecer", () => {
  assert.deepEqual(buscarCodigos(tabela, "ALIMENTACAO").map((x) => x.cclasstrib), ["200003"]);
  assert.deepEqual(buscarCodigos(tabela, "fornecimento educação").map((x) => x.cclasstrib), ["200034"]);
  assert.deepEqual(buscarCodigos(tabela, "fornecimento carro"), []);
});

test("busca por número: código exato, CST, prefixo", () => {
  assert.equal(buscarCodigos(tabela, "200003")[0].cclasstrib, "200003");
  assert.deepEqual(buscarCodigos(tabela, "200").map((x) => x.cclasstrib), ["200003", "200034"]);
  assert.deepEqual(buscarCodigos(tabela, "410").map((x) => x.cclasstrib), ["410001"]);
  assert.deepEqual(buscarCodigos(tabela, "999"), []);
});

test("busca: limita a 20 resultados", () => {
  const grande = Array.from({ length: 50 }, (_, i) => ({ cst: "000", cclasstrib: String(i).padStart(6, "0"), descricao: "item" }));
  assert.equal(buscarCodigos(grande, "item").length, 20);
  assert.equal(buscarCodigos(grande, "").length, 0);
});

test("texto da redução", () => {
  assert.equal(descreverReducao(0, 0), "Sem redução");
  assert.equal(descreverReducao(100, 100), "Alíquota zero");
  assert.equal(descreverReducao(60, 60), "Redução de 60%");
  assert.equal(descreverReducao(40, 100), "Redução de 40% no IBS e 100% na CBS");
  assert.equal(descreverReducao(30.5, 30.5), "Redução de 30,5%");
});

/* ---------------- Lista de preços ---------------- */

test("lista de preços: última coluna é o preço, cabeçalho ignorado", () => {
  const { itens, cabecalhoIgnorado } = lerListaPrecos(
    "Código\tProduto\tPreço\n001\tArroz 5kg\t100,00\n002\tFeijão\t1.000,00\n003\tSem preço\tconsultar"
  );
  assert.equal(cabecalhoIgnorado, true);
  assert.equal(itens.length, 3);
  assert.equal(itens[0].descricao, "001 – Arroz 5kg");
  assert.equal(itens[1].preco, 1000);
  assert.ok(itens[2].erro);
});

test("lista de preços: só a coluna do preço também funciona", () => {
  const { itens } = lerListaPrecos("100\n200,50\n");
  assert.equal(itens.length, 2);
  assert.equal(itens[0].descricao, "");
  assert.equal(itens[1].preco, 200.5);
});

test("lista de preços: mesmos valores da tela de preço único", () => {
  const { itens } = lerListaPrecos("A;100\nB;1000\nC;abc");
  const r = calcularListaPrecos(itens, "real");
  assert.equal(r.qtdValidos, 2);
  assert.equal(r.qtdErros, 1);
  assert.equal(r2(r.itens[0].resultado.precoNovo), 100.28);
  assert.equal(r2(r.itens[1].resultado.precoNovo), 1002.79);
  assert.equal(formatarPercentualComSinal(r.variacaoMedia), "+0,28%");
  const p = calcularListaPrecos(itens, "presumido");
  assert.equal(r2(p.itens[0].resultado.precoNovo), 106.47);
});

test("parcelas do crédito do estoque", () => {
  assert.equal(r2(valorParcela(138.75, 12)), 11.56);
  assert.equal(valorParcela(100, 0), 0);
});

test("preço novo com redução de alíquota do cClassTrib", () => {
  const r60 = calcularPrecoNovo(100, "real", { reducao: { cbs: 60, ibs: 60 } });
  assert.equal(arredondar(r60.liquido), 90.75);
  assert.equal(arredondar(r60.cbs), 3.78);      // 90,75 × 4,16%
  assert.equal(arredondar(r60.ibs), 0.04);
  assert.equal(arredondar(r60.precoNovo), 94.56);
  assert.equal(r60.reducaoCbs, 60);

  const zero = calcularPrecoNovo(100, "real", { reducao: { cbs: 100, ibs: 100 } });
  assert.equal(arredondar(zero.precoNovo), 90.75);
  assert.equal(zero.cbs, 0);

  const misto = calcularPrecoNovo(100, "real", { reducao: { cbs: 100, ibs: 60 } });
  assert.equal(arredondar(misto.precoNovo), 90.79);

  // sem redução continua igual ao cálculo de sempre
  assert.equal(arredondar(calcularPrecoNovo(100, "real", { reducao: { cbs: 0, ibs: 0 } }).precoNovo), 100.28);
  // valores fora da faixa são limitados a 0–100
  assert.equal(calcularPrecoNovo(100, "real", { reducao: { cbs: 150, ibs: -5 } }).reducaoCbs, 100);
});

test("lista de preços aplica a mesma redução a todos os itens", () => {
  const { itens } = lerListaPrecos("Consulta\t100,00\nExame\t200,00");
  const r = calcularListaPrecos(itens, "real", { reducao: { cbs: 60, ibs: 60 } });
  assert.equal(arredondar(r.itens[0].resultado.precoNovo), 94.56);
  assert.equal(arredondar(r.itens[1].resultado.precoNovo), 189.12);
});

test("agenda: prazos viram eventos de dia inteiro com lembretes", () => {
  const ics = montarAgendaIcs([
    { data: "2027-01-01", texto: "CBS começa (10,4%); PIS/Cofins acabam." },
    { data: "2027-06-30", texto: "Último dia para apropriar o crédito do estoque de 31/12/2026, uma descrição longa o bastante para precisar dobrar a linha do arquivo." },
  ], { agora: new Date("2026-12-20T12:00:00Z"), link: "https://exemplo.com/app/" });
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 2);
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20270101\r\nDTEND;VALUE=DATE:20270102"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20270630\r\nDTEND;VALUE=DATE:20270701"));
  assert.ok(ics.includes("TRIGGER:-P7D") && ics.includes("TRIGGER:-P1D"));
  assert.ok(ics.includes("DTSTAMP:20261220T120000Z"));
  assert.ok(ics.includes("(10\\,4%)\\; PIS/Cofins")); // vírgula e ponto e vírgula escapados
  // nenhuma linha passa de 75 bytes
  for (const linha of ics.split("\r\n")) assert.ok(new TextEncoder().encode(linha).length <= 75, linha);
  // virada de ano no fim de dezembro
  assert.ok(montarAgendaIcs([{ data: "2027-12-31", texto: "x" }]).includes("DTEND;VALUE=DATE:20280101"));
});

test("busca com palavras do dia a dia (sinônimos)", () => {
  assert.deepEqual(buscarCodigos(tabela, "escola").map((x) => x.cclasstrib), ["200034"]);
  assert.deepEqual(buscarCodigos(tabela, "Comida").map((x) => x.cclasstrib), ["200003"]);
  assert.deepEqual(buscarCodigos(tabela, "comidas").map((x) => x.cclasstrib), ["200003"]);
  assert.deepEqual(buscarCodigos(tabela, "fornecimento escola").map((x) => x.cclasstrib), ["200034"]);
  assert.deepEqual(buscarCodigos(tabela, "escola comida"), []);
});

test("busca real: remédio acha medicamentos e aluguel acha locação", async () => {
  const { readFile } = await import("node:fs/promises");
  const real = JSON.parse(await readFile(new URL("../data/cclasstrib.json", import.meta.url)));
  const itens = Array.isArray(real) ? real : real.itens;
  for (const [palavra, trecho] of [["remédio", "medicament"], ["aluguel", "loca"], ["dentista", "saude"], ["gasolina", "combust"]]) {
    const achados = buscarCodigos(itens, palavra, 50);
    assert.ok(achados.length > 0, palavra);
    assert.ok(achados.some((x) => normalizarTexto(x.descricao).includes(trecho)), palavra);
  }
});

test("novidades: selo Novo só no que chegou depois da última visita", () => {
  const itens = [{ data: "2026-12-19" }, { data: "2026-12-10" }, { data: "2026-12-01" }];
  const primeira = marcarNovidades(itens, null);
  assert.equal(primeira.novos, 0);
  assert.equal(primeira.vistoAte, "2026-12-19");
  assert.ok(primeira.itens.every((n) => !n.novo));
  const depois = marcarNovidades(itens, "2026-12-05");
  assert.equal(depois.novos, 2);
  assert.deepEqual(depois.itens.map((n) => n.novo), [true, true, false]);
  assert.equal(depois.vistoAte, "2026-12-19");
  assert.equal(marcarNovidades([], "2026-12-05").vistoAte, "2026-12-05");
});

test("aviso de vencimento do plano", () => {
  assert.equal(avisoVencimento("2027-01-31", "2026-12-20"), null);
  assert.deepEqual(avisoVencimento("2026-12-30", "2026-12-20"), { dias: 10, vencido: false });
  assert.deepEqual(avisoVencimento("2026-12-20", "2026-12-20"), { dias: 0, vencido: false });
  assert.deepEqual(avisoVencimento("2026-12-18", "2026-12-20"), { dias: -2, vencido: true });
  assert.deepEqual(avisoVencimento("2027-03-02", "2027-02-27"), { dias: 3, vencido: false });
  assert.equal(avisoVencimento("2099-12-31", "2026-12-20"), null);
  assert.equal(avisoVencimento(undefined, "2026-12-20"), null);
});

test("favoritos: liga, desliga e mantém o mais recente primeiro", () => {
  let f = alternarFavorito(null, "200009");
  f = alternarFavorito(f, "011002");
  assert.deepEqual(f, ["011002", "200009"]);
  assert.deepEqual(alternarFavorito(f, "200009"), ["011002"]);
  assert.equal(alternarFavorito(["a", "b"], "c", 2).length, 2);
});

test("histórico: mais recente primeiro, sem repetidos, substitui enquanto digita", () => {
  const e = (chave, grupo, em) => ({ chave, grupo, em });
  let h = registrarHistorico([], e("a|10", "a", 0));
  h = registrarHistorico(h, e("a|100", "a", 3000));          // ainda digitando: substitui
  assert.deepEqual(h.map((x) => x.chave), ["a|100"]);
  h = registrarHistorico(h, e("b|50", "b", 20000));
  h = registrarHistorico(h, e("a|100", "a", 60000));         // repetido: sobe para o topo
  assert.deepEqual(h.map((x) => x.chave), ["a|100", "b|50"]);
  h = registrarHistorico(h, e("a|200", "a", 90000));         // mesmo item, mais tarde: nova linha
  assert.deepEqual(h.map((x) => x.chave), ["a|200", "a|100", "b|50"]);
  let muitos = [];
  for (let i = 0; i < 15; i++) muitos = registrarHistorico(muitos, e("x" + i, "g" + i, i * 1e5));
  assert.equal(muitos.length, 10);
  assert.equal(muitos[0].chave, "x14");
});

test("checklist por cliente: lê formato antigo e novo", () => {
  assert.deepEqual(lerChecklistClientes(null), { atual: "", clientes: {} });
  assert.deepEqual(lerChecklistClientes([true, false]), { atual: "", clientes: { "": [true, false] } });
  assert.deepEqual(lerChecklistClientes([]), { atual: "", clientes: {} });
  const novo = { atual: "Padaria", clientes: { Padaria: [true] } };
  assert.deepEqual(lerChecklistClientes(novo), novo);
  assert.deepEqual(lerChecklistClientes({ x: 1 }), { atual: "", clientes: {} });
});

test("proposta de honorários: texto, validade e erros", () => {
  const base = { escritorio: "Contabilidade Exemplo", cliente: "Padaria Sol", servicos: ["Serviço A", "Serviço B"], valor: 1500, hojeIso: "2026-12-20" };
  const r = montarProposta(base);
  assert.equal(r.ok, true);
  assert.equal(r.validade, "2027-01-04");
  const t = r.linhas.join("\n");
  assert.match(t, /De: Contabilidade Exemplo/);
  assert.match(t, /Para: Padaria Sol/);
  assert.match(t, /• Serviço A\n• Serviço B/);
  assert.match(t, /Investimento: R\$\s1\.500,00 \(valor único\)/);
  assert.match(t, /válida até 04\/01\/2027/);
  assert.doesNotMatch(t, /Condições|Contato/);
  const m = montarProposta({ ...base, tipo: "mensal", condicoes: "Todo dia 10", contato: "(55) 99999-0000", validadeDias: 30 });
  assert.match(m.linhas.join("\n"), /por mês\nCondições: Todo dia 10\nProposta válida até 19\/01\/2027\.\nContato: \(55\) 99999-0000/);
  assert.equal(montarProposta({ ...base, cliente: " " }).ok, false);
  assert.equal(montarProposta({ ...base, servicos: [] }).ok, false);
  assert.equal(montarProposta({ ...base, valor: NaN }).ok, false);
});

test("cópia de segurança: só dados do app e nunca a chave privada", () => {
  const c = montarBackup({
    "reformaFacil.licenca.v1": '"RF1.x"',
    "reformaFacil.chavePrivada.v1": '"SEGREDO"',
    "outroApp": "1",
  }, "2026-12-20T10:00:00Z");
  assert.deepEqual(Object.keys(c.itens), ["reformaFacil.licenca.v1"]);
  const r = lerBackup(JSON.stringify(c));
  assert.equal(r.ok, true);
  assert.deepEqual(r.itens, { "reformaFacil.licenca.v1": '"RF1.x"' });
  const malicioso = JSON.stringify({ app: "Reforma Contábil", formato: 1, itens: { "reformaFacil.chavePrivada.v1": "x", "x": "y", "reformaFacil.a": 5 } });
  assert.deepEqual(lerBackup(malicioso).itens, {});
  assert.equal(lerBackup("não é json").ok, false);
  assert.equal(lerBackup('{"app":"outro"}').ok, false);
});

test("mensagens prontas: saudação com e sem nome, assinatura", () => {
  const m = MENSAGENS_CLIENTES[1];
  const a = montarMensagem(m, { cliente: " Padaria Sol ", assinatura: "Contabilidade Exemplo" });
  assert.ok(a.startsWith("Olá, Padaria Sol! Precisamos do inventário"));
  assert.ok(a.endsWith("\n\nContabilidade Exemplo"));
  const b = montarMensagem(m);
  assert.ok(b.startsWith("Olá! "));
  assert.ok(!b.includes("{"));
  for (const x of MENSAGENS_CLIENTES) assert.ok(x.texto.includes("{ola}") && x.texto.includes("{assinatura}"), x.titulo);
});

test("resumo das novidades da semana", () => {
  const itens = [
    { titulo: "A", link: "https://a.gov.br", data: "2026-12-19", fonte: "Fazenda" },
    { titulo: "B", link: "https://b.gov.br", data: "2026-12-14", fonte: "Receita" },
    { titulo: "C", link: "https://c.gov.br", data: "2026-12-13", fonte: "Senado" },
    { titulo: "D", link: "javascript:x", data: "2026-12-18", fonte: "?" },
  ];
  const r = resumoNovidades(itens, "2026-12-20", 7);
  assert.equal(r.qtd, 2);
  assert.match(r.texto, /^Novidades oficiais da Reforma Tributária \(14\/12 a 20\/12\)/);
  assert.match(r.texto, /• A \(Fazenda, 19\/12\)\n  https:\/\/a\.gov\.br/);
  assert.doesNotMatch(r.texto, /• C|javascript/);
  assert.deepEqual(resumoNovidades([], "2026-12-20"), { qtd: 0, texto: "" });
});

test("resumo das novidades: limita o tamanho da mensagem", () => {
  const itens = Array.from({ length: 11 }, (_, i) => ({ titulo: "N" + i, link: "https://x.gov.br/" + i, data: "2026-12-19", fonte: "Receita" }));
  const r = resumoNovidades(itens, "2026-12-20", 7, 8);
  assert.equal(r.qtd, 11);
  assert.equal((r.texto.match(/^• /gm) || []).length, 8);
  assert.match(r.texto, /… e mais 3 notícias da semana\.$/);
});

test("diagnóstico: Simples que vende a empresas recebe o ponto da opção pelo regime regular", async () => {
  const { diagnosticarCliente } = await import("../calculos.js");
  const p = diagnosticarCliente({ regime: "simples", atividade: "comercio", vende: "empresas", estoque: true }, CONFIG);
  const t = p.map((x) => x.titulo).join(" | ");
  assert.match(t, /por fora do Simples/);
  assert.match(t, /Estoque no Simples/);
  assert.ok(p.find((x) => /por fora/.test(x.titulo)).artigos.includes(47));
});

test("diagnóstico: produtor rural pequeno não é contribuinte e não recebe ponto de nota com crédito", async () => {
  const { diagnosticarCliente } = await import("../calculos.js");
  const p = diagnosticarCliente({ regime: "rural", atividade: "agro", vende: "empresas", estoque: false, receitaAbaixo: true }, CONFIG);
  const t = p.map((x) => x.titulo).join(" | ");
  assert.match(t, /não é contribuinte/);
  assert.match(t, /crédito presumido/);
  assert.match(t, /Insumos agropecuários/);
  assert.doesNotMatch(t, /Cliente empresa/);
  const grande = diagnosticarCliente({ regime: "rural", atividade: "agro", vende: "empresas", estoque: false, receitaAbaixo: false }, CONFIG);
  assert.match(grande.map((x) => x.titulo).join(" | "), /é contribuinte/);
});

test("diagnóstico: todo artigo citado existe no texto da lei", async () => {
  const { diagnosticarCliente, OPCOES_DIAGNOSTICO: O } = await import("../calculos.js");
  const { readFileSync } = await import("node:fs");
  const lei = JSON.parse(readFileSync(new URL("../data/lc214.json", import.meta.url), "utf8"));
  const existe = new Set(lei.artigos.map((a) => String(a.n)));
  for (const [regime] of O.regime) for (const [atividade] of O.atividade) for (const [vende] of O.vende)
    for (const estoque of [true, false]) for (const receitaAbaixo of [true, false]) {
      const p = diagnosticarCliente({ regime, atividade, vende, estoque, receitaAbaixo }, CONFIG);
      assert.ok(p.length >= 2);
      for (const x of p) for (const a of x.artigos) assert.ok(existe.has(String(a)), `art. ${a}`);
    }
});

test("diagnóstico: Lucro Presumido com estoque usa o art. 381, I e o prazo do config", async () => {
  const { diagnosticarCliente, textoDiagnostico } = await import("../calculos.js");
  const p = diagnosticarCliente({ regime: "presumido", atividade: "comercio", vende: "consumidor", estoque: true }, CONFIG);
  const est = p.find((x) => /estoque/.test(x.titulo));
  assert.match(est.texto, /art\. 381, I\)/);
  assert.ok(est.texto.includes(CONFIG.prazoCreditoEstoque));
  assert.equal(est.ferramenta.hash, "#estoque");
  assert.match(textoDiagnostico("Contabilidade Exemplo", p), /^Diagnóstico da Reforma Tributária — Contabilidade Exemplo/);
});

test("carteira: junta diagnóstico e checklist e lista pendências", async () => {
  const { lerCarteira, resumoCarteira } = await import("../calculos.js");
  const { abaCarteira } = await import("../planilha.js");
  const carteira = lerCarteira({ clientes: {
    "Loja Exemplo": { regime: "simples", atividade: "comercio", vende: "empresas", estoque: false },
    "Indústria Exemplo": { regime: "presumido", atividade: "industria", vende: "ambos", estoque: true },
    "": { regime: "mei" },
  } });
  assert.equal(Object.keys(carteira.clientes).length, 2);
  const checklist = { atual: "", clientes: { "Loja Exemplo": [true, true, true], "Só Checklist": Array(8).fill(true) } };
  const linhas = resumoCarteira(carteira, checklist, 8, CONFIG);
  assert.deepEqual(linhas.map((l) => l.nome), ["Indústria Exemplo", "Loja Exemplo", "Só Checklist"]);
  const loja = linhas.find((l) => l.nome === "Loja Exemplo");
  assert.equal(loja.feitos, 3);
  assert.ok(loja.pendencias.includes("Decidir: IBS/CBS por fora do Simples"));
  assert.match(linhas[0].pendencias.join(" "), /Crédito do estoque/);
  const so = linhas.find((l) => l.nome === "Só Checklist");
  assert.deepEqual(so.pendencias, ["Fazer o diagnóstico"]);
  assert.equal(abaCarteira(linhas).linhas.length, 4);
  assert.deepEqual(lerCarteira(null), { clientes: {} });
});

test("simulador Simples: compras com crédito e venda a empresas favorecem o regime regular", async () => {
  const { simularOpcaoSimples: s } = await import("../calculos.js");
  const b2b = s({ faturamento: 100000, percEmpresas: 100, compras: 60000, aliqDas: 10, parteIbsCbs: 15, aliqIbsCbs: 10.5, reducao: 0 });
  assert.equal(b2b.simples.das, 10000);
  assert.equal(b2b.simples.creditoClientes, 1500);
  assert.equal(b2b.regular.das, 8500);
  assert.equal(b2b.regular.ibsCbs, 4200);           // 10,5% × (100.000 − 60.000)
  assert.equal(b2b.regular.creditoClientes, 10500);
  assert.equal(b2b.diferenca, 7800);                 // 1.500 do DAS + 6.300 de créditos
  assert.equal(b2b.recomendacao, "regular");
  const b2c = s({ faturamento: 100000, percEmpresas: 0, compras: 5000, aliqDas: 10, parteIbsCbs: 15, aliqIbsCbs: 10.5 });
  assert.equal(b2c.recomendacao, "simples");
  assert.ok(b2c.diferenca < 0);
  const zero = s({ faturamento: 100000, percEmpresas: 50, compras: 0, aliqDas: 10, parteIbsCbs: 15, aliqIbsCbs: 10.5, reducao: 100 });
  assert.equal(zero.aliqEfetiva, 0);
  assert.equal(zero.regular.ibsCbs, 0);
});
