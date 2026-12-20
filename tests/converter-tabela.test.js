import { test } from "node:test";
import assert from "node:assert/strict";
import { lerCsv, detectarSeparador, converterLinhas, decodificar, converterApi, textoReducao } from "../scripts/converter-tabela.js";

// Cabeçalho no formato da planilha oficial, com título acima e células com quebra de linha.
const CSV = [
  "Tabela de Classificação Tributária;;;;;;;;;",
  "CST-IBS/CBS;Descrição CST-IBS/CBS;cClassTrib;Nome cClassTrib;Descrição cClassTrib;LC 214/25;pRedIBS;pRedCBS;Início Vigência;Fim Vigência",
  "0;Tributação integral;1;Situações tributadas integralmente;\"Situações tributadas integralmente\npelo IBS e CBS.\";;0,00;0,00;01/01/2026;",
  "200;Alíquota reduzida;200003;Cesta básica;Vendas de produtos destinados à alimentação humana;Art. 125;100,00;100,00;01/01/2026;",
  "200;Alíquota reduzida;200034;Educação;Fornecimento dos serviços de educação;Art. 129;60,00;60,00;01/01/2026;",
  "999;Antigo;999999;Vencido;Código vencido;;0;0;01/01/2026;31/12/2025",
  ";;;;;;;;;"
].join("\r\n");

test("conversor: detecta separador e lê células com quebra de linha", () => {
  assert.equal(detectarSeparador(CSV), ";");
  const linhas = lerCsv(CSV);
  assert.equal(linhas.length, 6); // linha vazia final descartada
  assert.equal(linhas[2][4], "Situações tributadas integralmente\npelo IBS e CBS.");
});

test("conversor: mapeia colunas, completa zeros e descreve a redução", () => {
  const { itens, ignorados } = converterLinhas(lerCsv(CSV), { hoje: new Date(2026, 11, 20) });
  assert.equal(itens.length, 3);
  assert.equal(ignorados.vencidos, 1);
  assert.deepEqual(itens[0], {
    cst: "000", cclasstrib: "000001",
    descricao: "Situações tributadas integralmente pelo IBS e CBS.",
    reducao: "Sem redução", pRedIBS: 0, pRedCBS: 0, fundamento: "",
    nome: "Situações tributadas integralmente"
  });
  assert.equal(itens[1].reducao, "Alíquota zero");
  assert.equal(itens[1].fundamento, "LC 214/2025, Art. 125");
  assert.equal(itens[2].reducao, "Redução de 60%");
});

test("conversor: CSV com vírgula e Windows-1252", () => {
  const texto = "cst,cclasstrib,descricao,pRedIBS,pRedCBS,fundamento\n200,200034,Educação,60,60,Art. 129\n";
  const buffer = Buffer.from(texto, "latin1"); // "ç" e "ã" em 1 byte, como o Excel salva
  const lido = decodificar(buffer);
  assert.ok(lido.includes("Educação"));
  const { itens } = converterLinhas(lerCsv(lido));
  assert.equal(itens[0].descricao, "Educação");
  assert.equal(itens[0].fundamento, "Art. 129");
});

test("conversor: erro claro se faltar a coluna cClassTrib", () => {
  assert.throws(() => converterLinhas(lerCsv("a;b;c\n1;2;3")), /cClassTrib/);
});

test("conversor: texto da redução por tipo de tratamento", () => {
  assert.equal(textoReducao({ pRedIBS: 60, pRedCBS: 60, tipoAliquota: "Padrão", tratamento: "Alíquota reduzida em 60%" }), "Redução de 60%");
  assert.equal(textoReducao({ pRedIBS: 100, pRedCBS: 100, tipoAliquota: "Padrão", tratamento: "Alíquota zero" }), "Alíquota zero");
  assert.equal(textoReducao({ tipoAliquota: "Padrão", tratamento: "Tributação integral" }), "Sem redução");
  assert.equal(textoReducao({ tipoAliquota: "Sem alíquota", tratamento: "Isenção" }), "Isenção");
  assert.equal(textoReducao({ pRedIBS: 100, pRedCBS: 100, tipoAliquota: "Sem alíquota", tratamento: "Imunidade e não incidência" }), "Imunidade e não incidência");
  assert.equal(textoReducao({ tipoAliquota: "Fixa", tratamento: "Alíquota fixa" }), "Sem redução (Alíquota fixa)");
  assert.equal(textoReducao({}), "Sem redução");
});

test("conversor: junta classificações e fundamentações da API da Calculadora", () => {
  const classificacoes = [
    { codigo: "200034", descricao: "Fornecimento dos alimentos  destinados ao consumo humano (Anexo VII)", tipoAliquota: "Padrão",
      descricaoTratamentoTributario: "Alíquota reduzida em 60%", percentualReducaoCbs: 60.0, percentualReducaoIbsUf: 60.0, percentualReducaoIbsMun: 60.0 },
    { codigo: "000001", descricao: "Situações tributadas integralmente pelo IBS e CBS.", tipoAliquota: "Padrão",
      descricaoTratamentoTributario: "Tributação integral", percentualReducaoCbs: 0, percentualReducaoIbsUf: 0, percentualReducaoIbsMun: 0 },
    { codigo: "200025", descricao: "Misto", tipoAliquota: "Padrão",
      descricaoTratamentoTributario: "Alíquota zero apenas CBS e reduzida em 60% para IBS", percentualReducaoCbs: 100, percentualReducaoIbsUf: 60, percentualReducaoIbsMun: 60 }
  ];
  const fundamentacoes = [
    { codigoClassificacaoTributaria: "200034", codigoSituacaoTributaria: "200", textoCurto: "Art. 135" },
    { codigoClassificacaoTributaria: "000001", codigoSituacaoTributaria: "000", textoCurto: "LC 214/2025" },
    { codigoClassificacaoTributaria: "200025", codigoSituacaoTributaria: "200", textoCurto: "Art. 1\\n, I" }
  ];
  const { itens } = converterApi(classificacoes, fundamentacoes);
  assert.deepEqual(itens.map((x) => x.cclasstrib), ["000001", "200025", "200034"]);
  assert.deepEqual(itens[2], {
    cst: "200", cclasstrib: "200034",
    descricao: "Fornecimento dos alimentos destinados ao consumo humano (Anexo VII)",
    reducao: "Redução de 60%", pRedIBS: 60, pRedCBS: 60, fundamento: "LC 214/2025, Art. 135"
  });
  assert.equal(itens[0].reducao, "Sem redução");
  assert.equal(itens[0].fundamento, "LC 214/2025");
  assert.equal(itens[1].reducao, "Redução de 60% no IBS e 100% na CBS");
  assert.equal(itens[1].fundamento, "LC 214/2025, Art. 1, I");
});

/* ---------------- Vigia de alíquotas ---------------- */
import { dataConsulta, compararLeituras } from "../scripts/vigiar-aliquotas.js";

test("vigia: consulta nunca antes de 01/01/2027", () => {
  assert.equal(dataConsulta(new Date("2026-12-20T12:00:00Z")), "2027-01-01");
  assert.equal(dataConsulta(new Date("2027-03-05T12:00:00Z")), "2027-03-05");
});

test("vigia: aponta só o que mudou", () => {
  assert.deepEqual(compararLeituras({ a: 1, b: 2 }, { a: 1, b: 3 }), [{ nome: "b", antes: 2, depois: 3 }]);
  assert.deepEqual(compararLeituras({ a: 1 }, { a: 1 }), []);
  assert.deepEqual(compararLeituras({}, { a: 1 }), [{ nome: "a", antes: null, depois: 1 }]);
});

/* ---------------- Novidades oficiais ---------------- */
import { lerFeed, filtrarReforma, juntar, lerData } from "../scripts/buscar-novidades.js";

const RSS1 = `<rdf:RDF><item rdf:about="x"><title>Receita e Comitê Gestor prorrogam prazo da CBS</title>
<link>https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/dezembro/prazo-cbs</link>
<description>Novo prazo &amp; regras</description><dc:subject>REFORMA TRIBUTÁRIA</dc:subject>
<dc:date>2026/12/19 16:03:00 GMT-3</dc:date><dc:type>Notícia</dc:type></item>
<item><title>Foto</title><link>https://www.gov.br/receitafederal/foto.png/view</link><dc:type>Image</dc:type></item>
<item><title>Concurso</title><link>https://www.gov.br/receitafederal/pasta</link><dc:type>Folder</dc:type></item></rdf:RDF>`;

const RSS2 = `<rss><channel><item><title>Carros voadores avançam</title><link>https://www12.senado.leg.br/a</link><pubDate>2026-12-18T20:27:34Z</pubDate></item>
<item><title>Senado aprova regulamentação do IBS</title><link>https://www12.senado.leg.br/b</link><description><![CDATA[Texto <b>sobre</b> o Comitê Gestor]]></description><pubDate>2026-12-17T10:00:00Z</pubDate></item></channel></rss>`;

test("novidades: lê RSS 1.0 do gov.br e ignora pastas e imagens", () => {
  const itens = lerFeed(RSS1, "Receita Federal");
  assert.equal(itens.length, 1);
  assert.equal(itens[0].data, "2026-12-19");
  assert.equal(lerData("2026-12-18T20:27:34Z"), "2026-12-18");
});

test("novidades: filtra só a reforma e marca adiamentos", () => {
  const r = filtrarReforma([...lerFeed(RSS1, "Receita Federal"), ...lerFeed(RSS2, "Senado")]);
  assert.deepEqual(r.map((n) => n.titulo), ["Receita e Comitê Gestor prorrogam prazo da CBS", "Senado aprova regulamentação do IBS"]);
  assert.equal(r[0].importante, true);
  assert.equal(r[1].importante, false);
  assert.equal("resumo" in r[0], false);
});

test("novidades: junta sem repetir link nem título e ordena por data", () => {
  const a = [{ titulo: "Velha", link: "https://x/1", data: "2026-12-01", fonte: "R" }];
  const b = [
    { titulo: "Nova", link: "https://x/2", data: "2026-12-10", fonte: "R" },
    { titulo: "NOVA", link: "https://y/2", data: "2026-12-10", fonte: "F" },
    { titulo: "Velha", link: "https://x/1", data: "2026-12-01", fonte: "R" }
  ];
  const r = juntar(a, b, new Date("2026-12-20T12:00:00Z"));
  assert.deepEqual(r.map((n) => n.titulo), ["Nova", "Velha"]);
  assert.deepEqual(juntar([{ titulo: "Antiga", link: "https://z", data: "2020-01-01", fonte: "R" }], [], new Date("2026-12-20T12:00:00Z")), []);
});
