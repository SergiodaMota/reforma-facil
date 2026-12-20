import { test } from "node:test";
import assert from "node:assert/strict";
import { lerNotasTecnicas, juntarNotas } from "../scripts/vigiar-notas-tecnicas.js";

const html = `<div class="indentacaoConteudo">
<p><span class="tituloConteudo">Nota T&eacute;cnica 2025.002 - Vers&atilde;o 1.34 - Reforma Tribut&aacute;ria do Consumo</span><br>
Publicado em 12/12/2026 <a href="exibirArquivo.aspx?conteudo=abc&amp;x=1">Download</a></p>
<p><a href="/portal/exibirArquivo.aspx?conteudo=def">NT 2024.003 v1.10 - Mudanças no leiaute</a> 03/11/2026</p>
<p><a href="https://outro.gov.br/x.pdf">Manual de Orientação</a></p>
<p><a href="exibirArquivo.aspx?conteudo=BEIigWk JUg=">Nota Técnica 2026.013 v.1.00 - Publicada em 18/12/2026</a></p>
</div>`;

test("notas técnicas: lê título, versão, link absoluto e data", () => {
  const n = lerNotasTecnicas(html, "https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo=x");
  assert.equal(n.length, 3);
  assert.equal(n[2].titulo, "Nota Técnica 2026.013 v.1.00");
  assert.equal(n[2].codigo, "2026.013 v1.00");
  assert.equal(n[2].data, "2026-12-18");
  assert.equal(n[0].codigo, "2025.002 v1.34");
  assert.match(n[0].titulo, /^Nota Técnica 2025\.002 - Versão 1\.34 - Reforma Tributária/);
  assert.equal(n[0].link, "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=abc&x=1");
  assert.equal(n[0].data, "2026-12-12");
  assert.equal(n[1].codigo, "2024.003 v1.10");
  assert.equal(n[1].data, "2026-11-03");
});

test("notas técnicas: primeira leitura é base; depois só a nova ganha data", () => {
  const lidas = lerNotasTecnicas(html, "https://www.nfe.fazenda.gov.br/portal/");
  const base = juntarNotas([], lidas, "2026-12-20");
  assert.deepEqual(base.novas, []);
  assert.deepEqual(base.itens.map((x) => x.vistaEm), ["2026-12-12", "", "2026-12-18"]); // recentes (≤ 15 dias) já contam como novas
  const nova = { titulo: "Nota Técnica 2026.001 - Versão 1.00", link: "https://www.nfe.fazenda.gov.br/a", codigo: "2026.001 v1.00", data: "" };
  const depois = juntarNotas(base.itens, [nova, ...lidas], "2026-12-21");
  assert.deepEqual(depois.novas.map((x) => x.codigo), ["2026.001 v1.00"]);
  assert.equal(depois.itens[0].vistaEm, "2026-12-21");
  assert.equal(depois.itens[1].vistaEm, "2026-12-12");
  assert.equal(depois.itens[2].vistaEm, "");
});
