// Reforma Contábil — navegação, telas, Copiar/WhatsApp/PDF.
// Os cálculos ficam em calculos.js; as alíquotas, em config.js.
import { CONFIG } from "./config.js";
import {
  parseValor, formatarMoeda, formatarNumero, formatarPercentual, formatarMoedaComSinal,
  formatarPercentualComSinal, calcularPrecoNovo, lerListaEstoque,
  calcularCreditoEstoque, buscarCodigos, normalizarTexto, descreverReducao,
  lerListaPrecos, calcularListaPrecos, valorParcela, montarPixCopiaECola, normalizarChavePix, montarAgendaIcs, marcarNovidades,
  avisoVencimento, alternarFavorito, registrarHistorico, lerChecklistClientes,
  SERVICOS_PROPOSTA, montarProposta, montarBackup, lerBackup,
  MENSAGENS_CLIENTES, montarMensagem, resumoNovidades,
  buscarNaLei, trechoDaLei, termosDaLei, buscarNosAnexos, cclasstribDoAnexo,
  OPCOES_DIAGNOSTICO, diagnosticarCliente, textoDiagnostico, classificarLote,
  lerCarteira, resumoCarteira, simularOpcaoSimples,
  GLOSSARIO, interpretarPedido, textoPrazos, acharMensagem, termoDoGlossario
} from "./calculos.js";
import { verificarLicenca, gerarLicenca } from "./licenca.js";
import { lerNfe, conferirNfe, abaConferencia } from "./nfe.js";
import { montarAbasReforma, montarXlsx, montarAbaHistorico, lerXlsx, lerTextoTabela, abaLoteNcm, abaCarteira } from "./planilha.js";

const $ = (sel, raiz = document) => raiz.querySelector(sel);
const $$ = (sel, raiz = document) => Array.from(raiz.querySelectorAll(sel));

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
));

const NOMES_REGIME = { real: "Lucro Real", presumido: "Presumido" };
const LIMITE_ALERTA = 0.03; // faixa amarela acima de 3%

/* ---------- Marca do escritório (config.js → escritorio) ---------- */
const ESCRITORIO = CONFIG.escritorio || {};
const zapDigitos = String(ESCRITORIO.whatsapp || "").replace(/\D/g, "");
const zapCompleto = zapDigitos ? (zapDigitos.length >= 12 && zapDigitos.startsWith("55") ? zapDigitos : "55" + zapDigitos) : "";
function formatarTelefone(d) {
  const n = d.startsWith("55") && d.length >= 12 ? d.slice(2) : d;
  if (n.length === 11) return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
  if (n.length === 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return n;
}
const ASSINATURA = ESCRITORIO.nome
  ? [ESCRITORIO.nome, zapDigitos ? `WhatsApp ${formatarTelefone(zapDigitos)}` : "", ESCRITORIO.site || ""].filter(Boolean).join(" · ")
  : "";

const AVISO_TEXTO = `Regras de ${CONFIG.versaoRegras} — sujeito a conferência.` +
  (ASSINATURA ? `\nCalculado por ${ASSINATURA}` : "");

/** Lê um arquivo de texto (UTF-8 ou o padrão do Excel no Windows). */
async function lerArquivoTexto(arquivo) {
  const buffer = await arquivo.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

/** Monta texto separado por TAB, que cola direto em colunas no Excel. */
function paraExcel(linhas) {
  return linhas.map((l) => l.map((c) => String(c ?? "").replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
}

function dataHoraAgora() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} às ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function rodapeImpressao(extra = "") {
  const licenciado = COBRANCA_ATIVA && LICENCA && LICENCA.ok ? `Licenciado para ${esc(LICENCA.nome)} · ` : "";
  return `<p class="rodape-impressao">${ASSINATURA ? `Elaborado por ${esc(ASSINATURA)}<br>` : ""}${licenciado}Gerado em ${esc(dataHoraAgora())} · Regras de ${esc(CONFIG.versaoRegras)}${extra ? " · " + esc(extra) : ""} · Ferramenta de apoio: confira antes de usar.</p>`;
}

/* =================================================================== */
/* Armazenamento local (nada sai do aparelho)                           */
/* =================================================================== */

const armazenamento = {
  ler(chave) {
    try { return JSON.parse(localStorage.getItem(chave)); } catch { return null; }
  },
  gravar(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); return true; } catch { return false; }
  },
  apagar(chave) {
    try { localStorage.removeItem(chave); } catch { /* sem acesso: ignora */ }
  }
};

/* =================================================================== */
/* Plano Profissional: código de acesso assinado (sem servidor)         */
/* =================================================================== */

const VENDA = CONFIG.venda || {};
const COBRANCA_ATIVA = Boolean(VENDA.pixChave && VENDA.chavePublica);
const CHAVE_LICENCA = "reformaFacil.licenca.v1";
const LIMITE_GRATIS = 5; // itens da lista de preços sem o plano
const TELAS_PAGAS = ["lista", "estoque"]; // PDF e Excel destas telas pedem o plano
const FERRAMENTAS = ["assistente", "preco", "lista", "estoque", "codigo", "proposta", "lei", "ncm", "xml", "clientes", "simples"]; // só abrem com o plano

function hojeIso() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Letra maior (preferência guardada no aparelho)
const CHAVE_LETRA = "reformaFacil.letraGrande.v1";
function aplicarLetra(grande) {
  document.documentElement.classList.toggle("letra-grande", grande);
  const b = document.getElementById("letra-maior");
  if (b) {
    b.setAttribute("aria-pressed", String(grande));
    b.textContent = grande ? "A− Letra" : "A+ Letra";
  }
}
aplicarLetra(armazenamento.ler(CHAVE_LETRA) === true);
document.getElementById("letra-maior").addEventListener("click", () => {
  const grande = !document.documentElement.classList.contains("letra-grande");
  armazenamento.gravar(CHAVE_LETRA, grande);
  aplicarLetra(grande);
});

let LICENCA = null;
if (COBRANCA_ATIVA) {
  const codigoSalvo = armazenamento.ler(CHAVE_LICENCA);
  if (codigoSalvo) LICENCA = await verificarLicenca(codigoSalvo, VENDA.chavePublica, hojeIso());
}
const temPlano = () => !COBRANCA_ATIVA || Boolean(LICENCA && LICENCA.ok);

let motivoPlano = "";
function irParaPlano(motivo) {
  motivoPlano = motivo;
  location.hash = "#plano";
}

/* =================================================================== */
/* Copiar / WhatsApp / PDF                                              */
/* =================================================================== */

async function copiarTexto(texto) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch { /* cai no método alternativo */ }
  // Alternativa para navegadores sem a API de área de transferência
  const area = document.createElement("textarea");
  area.value = texto;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { ok = false; }
  area.remove();
  return ok;
}

function feedbackBotao(botao, texto) {
  if (!botao.dataset.rotulo) botao.dataset.rotulo = botao.textContent;
  clearTimeout(botao._timer);
  botao.textContent = texto;
  botao.classList.add("copiado");
  botao._timer = setTimeout(() => {
    botao.textContent = botao.dataset.rotulo;
    botao.classList.remove("copiado");
  }, 2000);
}

async function copiarComFeedback(botao, texto) {
  if (!texto) { feedbackBotao(botao, "Nada a copiar"); return; }
  const ok = await copiarTexto(texto);
  feedbackBotao(botao, ok ? "Copiado!" : "Não copiou");
}

function abrirWhatsApp(texto) {
  if (!texto) return;
  window.open("https://wa.me/?text=" + encodeURIComponent(texto), "_blank", "noopener");
}

// Cada tela informa: texto para copiar/WhatsApp e HTML para impressão.
const telas = {};

function telaAtual() {
  const h = location.hash.replace("#", "");
  return telas[h] ? h : "inicio";
}

function montarImpressao() {
  if (TELAS_PAGAS.includes(telaAtual()) && !temPlano()) {
    $("#impressao").innerHTML = `<h1>Recurso do Plano Profissional</h1><p>O PDF faz parte do Plano Profissional do Reforma Contábil. Ative em: Tela inicial → Plano Profissional.</p>`;
    return;
  }
  const tela = telas[telaAtual()];
  $("#impressao").innerHTML = tela && tela.impressao ? tela.impressao() : "";
}

function imprimir() {
  montarImpressao();
  window.print();
}

// Também monta a impressão se a pessoa usar o menu "Imprimir" do navegador.
window.addEventListener("beforeprint", montarImpressao);

document.addEventListener("click", (ev) => {
  const botao = ev.target.closest("[data-acao]");
  if (!botao) return;
  const grupo = botao.closest("[data-acoes]");
  const tela = grupo && telas[grupo.dataset.acoes];
  if (!tela) return;
  const acao = botao.dataset.acao;
  if ((acao === "pdf" || acao === "excel") && TELAS_PAGAS.includes(grupo.dataset.acoes) && !temPlano()) {
    irParaPlano(acao === "pdf" ? "O PDF é do Plano Profissional." : "Copiar para Excel é do Plano Profissional.");
    return;
  }
  if (acao === "copiar") copiarComFeedback(botao, tela.texto());
  else if (acao === "whatsapp") {
    const t = tela.texto();
    if (t) abrirWhatsApp(t); else feedbackBotao(botao, "Nada a enviar");
  } else if (acao === "pdf") imprimir();
  else if (acao === "excel" && tela.excel) copiarComFeedback(botao, tela.excel());
});

/* =================================================================== */
/* Navegação por hash: #preco, #estoque, #codigo                        */
/* =================================================================== */

function mostrarTela() {
  let nome = telaAtual();
  if (FERRAMENTAS.includes(nome) && !temPlano()) {
    motivoPlano = "As ferramentas são liberadas depois do pagamento. É rápido: Pix + código pelo WhatsApp.";
    history.replaceState(null, "", "#plano");
    nome = "plano";
  }
  $$(".tela").forEach((s) => { s.hidden = s.id !== "tela-" + nome; });
  const secao = $("#tela-" + nome);
  document.title = nome === "inicio" ? "Reforma Contábil" : `${secao.dataset.titulo} — Reforma Contábil`;
  window.scrollTo(0, 0);
  const h1 = $("h1", secao);
  if (h1 && document.readyState === "complete") h1.focus({ preventScroll: true });
  if (telas[nome] && telas[nome].aoMostrar) telas[nome].aoMostrar();
}

window.addEventListener("hashchange", mostrarTela);

/* =================================================================== */
/* Redução de alíquota (cClassTrib) — usada no Preço novo e na Lista    */
/* =================================================================== */

// Redução escolhida no "Achar o código", à espera da tela que vai usá-la.
let reducaoPendente = null;
// Artigo da lei a abrir quando a tela "Consultar a lei" aparecer (vindo de outra tela).
let leiPendente = null;
let clientePendente = null;   // nome vindo da Carteira para o Diagnóstico
let abrirChecklistDe = null;  // preenchida pelo checklist da tela inicial
const CHAVE_CARTEIRA = "reformaFacil.carteira.v1";
let leiAbrirMudancas = false;

function controleReducao(raiz, aoMudar) {
  const botoes = $$("[data-red]", raiz);
  const info = $("[data-red-info]", raiz);
  const ajudaPadrao = info.innerHTML;
  let atual = { cbs: 0, ibs: 0, codigo: null, texto: "" };

  function definir(red, avisar = true) {
    atual = { cbs: Number(red.cbs) || 0, ibs: Number(red.ibs) || 0, codigo: red.codigo || null, texto: red.texto || "" };
    botoes.forEach((b) => b.setAttribute("aria-pressed",
      String(atual.cbs === atual.ibs && Number(b.dataset.red) === atual.cbs)));
    info.innerHTML = atual.codigo
      ? `<strong>cClassTrib ${esc(atual.codigo)}</strong> — ${esc(descreverReducao(atual.ibs, atual.cbs))}${atual.texto ? `<br>${esc(atual.texto)}` : ""}`
      : ajudaPadrao;
    if (avisar) aoMudar();
  }
  botoes.forEach((b) => b.addEventListener("click", () => {
    const n = Number(b.dataset.red);
    definir({ cbs: n, ibs: n });
  }));
  return {
    valor: () => ({ cbs: atual.cbs, ibs: atual.ibs }),
    definir,
    estado: () => ({ ...atual }),
    /** Ex.: "Redução de 60% (cClassTrib 011002)" — vazio quando não há redução. */
    descricao() {
      if (!atual.cbs && !atual.ibs) return "";
      return descreverReducao(atual.ibs, atual.cbs) + (atual.codigo ? ` (cClassTrib ${atual.codigo})` : "");
    },
  };
}

/* =================================================================== */
/* Tela 1 — Preço novo                                                  */
/* =================================================================== */

(function telaPreco() {
  const inPreco = $("#preco-atual");
  const inPers = $("#pis-cofins-pers");
  const botoesRegime = $$("[data-regime]");
  let regime = "real";
  let ultimo = null; // último resultado válido
  const reducao = controleReducao($('[data-reducao="preco"]'), () => atualizar());
  const inItem = $("#preco-item");

  // Histórico dos últimos cálculos (gravado 1,5 s depois de parar de digitar)
  const CHAVE_HISTORICO = "reformaFacil.historicoPreco.v1";
  let historico = armazenamento.ler(CHAVE_HISTORICO);
  if (!Array.isArray(historico)) historico = [];
  let espera = null;

  function agendarHistorico() {
    clearTimeout(espera);
    espera = setTimeout(gravarHistorico, 1500);
  }

  function gravarHistorico() {
    const r = ultimo;
    if (!r || !(r.precoAtual > 0)) return;
    const red = reducao.estado();
    const grupo = [normalizarTexto(r.item), r.regime, inPers.value.trim(), red.cbs, red.ibs].join("|");
    historico = registrarHistorico(historico, {
      chave: grupo + "|" + r.precoAtual,
      grupo,
      em: Date.now(),
      item: r.item,
      texto: inPreco.value.trim(),
      pers: inPers.value.trim(),
      regime: r.regime,
      reducao: red,
      precoAtual: r.precoAtual,
      precoNovo: r.precoNovo,
      descReducao: r.textoReducao,
    });
    armazenamento.gravar(CHAVE_HISTORICO, historico);
    desenharHistorico();
  }

  function desenharHistorico() {
    $("#preco-historico-bloco").hidden = historico.length === 0;
    $("#preco-historico").innerHTML = historico.map((e, i) => `<li><button type="button" data-historico="${i}">
      <span class="hist-titulo">${esc(e.item || "Sem descrição")}</span>
      <span class="hist-valores">${esc(formatarMoeda(e.precoAtual))} → <strong>${esc(formatarMoeda(e.precoNovo))}</strong></span>
      <span class="hist-meta">${esc(NOMES_REGIME[e.regime] || "")}${e.descReducao ? " · " + esc(e.descReducao) : ""}${e.pers ? " · PIS/Cofins " + esc(e.pers) + "%" : ""}</span>
    </button></li>`).join("");
  }

  $("#preco-historico").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-historico]");
    if (!b) return;
    const e = historico[Number(b.dataset.historico)];
    if (!e) return;
    inItem.value = e.item || "";
    inPreco.value = e.texto;
    inPers.value = e.pers || "";
    if (e.pers) $("#tela-preco details.mais-opcoes").open = true;
    regime = e.regime;
    botoesRegime.forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.regime === regime)));
    atualizarAjuda();
    reducao.definir(e.reducao || { cbs: 0, ibs: 0 }, false);
    atualizar();
    clearTimeout(espera);
    $("#preco-novo").scrollIntoView({ behavior: "smooth", block: "center" });
  });
  $("#preco-historico-excel").addEventListener("click", () => {
    if (!historico.length) return;
    baixarArquivo(montarXlsx([montarAbaHistorico(historico, NOMES_REGIME)]), `historico-precos-${hojeIso()}.xlsx`,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  });
  $("#preco-historico-limpar").addEventListener("click", () => {
    historico = [];
    armazenamento.apagar(CHAVE_HISTORICO);
    desenharHistorico();
  });

  function aliquotaPersonalizada() {
    const txt = inPers.value.trim();
    if (!txt) { inPers.removeAttribute("aria-invalid"); $("#pis-cofins-erro").hidden = true; return undefined; }
    const pct = parseValor(txt.replace("%", ""));
    const valido = Number.isFinite(pct) && pct >= 0 && pct < 100;
    inPers.setAttribute("aria-invalid", String(!valido));
    $("#pis-cofins-erro").hidden = valido;
    return valido ? pct / 100 : NaN;
  }

  function atualizarAjuda() {
    $("#pis-cofins-ajuda").textContent =
      `Deixe em branco para usar ${formatarPercentual(CONFIG.pisCofins[regime])} (${NOMES_REGIME[regime]}).`;
    inPers.placeholder = formatarPercentual(CONFIG.pisCofins[regime]).replace("%", "");
  }

  function atualizar() {
    const txt = inPreco.value.trim();
    const preco = parseValor(txt);
    const pers = aliquotaPersonalizada();
    const precoValido = txt === "" || (Number.isFinite(preco) && preco >= 0);
    inPreco.setAttribute("aria-invalid", String(!precoValido));
    $("#preco-erro").hidden = precoValido;

    if (txt === "" || !Number.isFinite(preco) || preco < 0 || Number.isNaN(pers)) {
      ultimo = null;
      $("#preco-comparar").hidden = true;
      $("#preco-novo").textContent = "—";
      $("#preco-detalhes").hidden = true;
      $("#preco-alerta").hidden = true;
      return;
    }

    const r = calcularPrecoNovo(preco, regime, { pisCofins: pers, reducao: reducao.valor() });
    r.personalizado = pers !== undefined;
    r.textoReducao = reducao.descricao();
    r.item = inItem.value.trim();
    ultimo = r;
    agendarHistorico();

    $("#preco-novo").textContent = formatarMoeda(r.precoNovo);
    $("#preco-liquido").textContent = formatarMoeda(r.liquido);
    $("#preco-cbs-rotulo").textContent = `CBS (${formatarPercentual(r.aliqCbs)})`;
    $("#preco-cbs").textContent = formatarMoeda(r.cbs);
    $("#preco-ibs-rotulo").textContent = `IBS (${formatarPercentual(r.aliqIbs)})`;
    $("#preco-ibs").textContent = formatarMoeda(r.ibs);
    $("#preco-diferenca").textContent =
      `${formatarMoedaComSinal(r.diferenca)} (${formatarPercentualComSinal(r.diferencaPct)})`;
    $("#preco-detalhes").hidden = false;
    $("#preco-alerta").hidden = !(r.diferencaPct > LIMITE_ALERTA);

    // Comparação: o mesmo preço com cada redução
    const red = reducao.valor();
    $("#preco-comparar").hidden = false;
    $("#preco-comparar-linhas").innerHTML = [0, 30, 60, 100].map((n) => {
      const c = calcularPrecoNovo(preco, regime, { pisCofins: pers, reducao: { cbs: n, ibs: n } });
      const atual = red.cbs === n && red.ibs === n;
      return `<tr data-comparar="${n}"${atual ? ' class="atual"' : ""}>
        <td>${n === 0 ? "Nenhuma" : n === 100 ? "Zero (100%)" : n + "%"}</td>
        <td class="num">${esc(formatarMoeda(c.precoNovo))}</td>
        <td class="num">${esc(formatarPercentualComSinal(c.diferencaPct))}</td>
      </tr>`;
    }).join("");
  }

  function descricaoRegime(r) {
    return r.personalizado
      ? `${NOMES_REGIME[r.regime]}, PIS/Cofins ${formatarPercentual(r.aliqPisCofins)}`
      : NOMES_REGIME[r.regime];
  }

  botoesRegime.forEach((b) => b.addEventListener("click", () => {
    regime = b.dataset.regime;
    botoesRegime.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    atualizarAjuda();
    atualizar();
  }));
  inPreco.addEventListener("input", atualizar);
  inPers.addEventListener("input", atualizar);
  inItem.addEventListener("input", atualizar);
  $("#preco-comparar-linhas").addEventListener("click", (ev) => {
    const tr = ev.target.closest("[data-comparar]");
    if (!tr) return;
    const n = Number(tr.dataset.comparar);
    reducao.definir({ cbs: n, ibs: n });
  });
  desenharHistorico();

  telas.preco = {
    aoMostrar() {
      if (reducaoPendente && reducaoPendente.destino === "preco") {
        reducao.definir(reducaoPendente);
        reducaoPendente = null;
      }
    },
    texto() {
      const r = ultimo;
      if (!r) return "";
      return [
        r.item ? `Produto/serviço: ${r.item}` : null,
        `Preço atual: ${formatarMoeda(r.precoAtual)} (${descricaoRegime(r)})`,
        `Preço novo com CBS/IBS: ${formatarMoeda(r.precoNovo)}`,
        r.textoReducao || null,
        `Valor sem tributo: ${formatarMoeda(r.liquido)} | CBS: ${formatarMoeda(r.cbs)} | IBS: ${formatarMoeda(r.ibs)}`,
        AVISO_TEXTO
      ].filter(Boolean).join("\n");
    },
    impressao() {
      const r = ultimo;
      if (!r) return `<h1>Preço novo com CBS/IBS</h1><p>Nenhum preço informado.</p>${rodapeImpressao()}`;
      const linhas = [
        ...(r.item ? [["Produto/serviço", r.item]] : []),
        ["Preço atual", formatarMoeda(r.precoAtual)],
        ["Regime atual", NOMES_REGIME[r.regime]],
        [`PIS/Cofins embutido${r.personalizado ? " (personalizado)" : ""}`, formatarPercentual(r.aliqPisCofins)],
        ...(r.textoReducao ? [["Tratamento (cClassTrib)", r.textoReducao]] : []),
        ["Valor sem tributo", formatarMoeda(r.liquido)],
        [`CBS (${formatarPercentual(r.aliqCbs)})`, formatarMoeda(r.cbs)],
        [`IBS (${formatarPercentual(r.aliqIbs)})`, formatarMoeda(r.ibs)],
        ["Preço novo", formatarMoeda(r.precoNovo)],
        ["Diferença", `${formatarMoedaComSinal(r.diferenca)} (${formatarPercentualComSinal(r.diferencaPct)})`]
      ];
      return `
        <h1>Preço novo com CBS/IBS</h1>
        <p class="destaque">Preço novo: ${esc(formatarMoeda(r.precoNovo))}</p>
        <table><tbody>${linhas.map(([a, b]) => `<tr><th>${esc(a)}</th><td class="num">${esc(b)}</td></tr>`).join("")}</tbody></table>
        ${r.diferencaPct > LIMITE_ALERTA ? `<p class="aviso"><strong>Atenção:</strong> aumento relevante — vale revisar créditos e margem com o cliente.</p>` : ""}
        <p><em>Cálculo: valor sem tributo = preço atual × (1 − PIS/Cofins); preço novo = valor sem tributo + CBS + IBS. Não considera créditos das compras, que podem reduzir o custo real.</em></p>
        ${rodapeImpressao()}`;
    }
  };

  atualizarAjuda();
  atualizar();
})();

/* =================================================================== */
/* Tela 2 — Crédito do estoque                                          */
/* =================================================================== */

(function telaEstoque() {
  const CHAVE = "reformaFacil.estoque.v1";
  const inTexto = $("#estoque-texto");
  const inArquivo = $("#estoque-arquivo");
  const inCliente = $("#estoque-cliente");
  const tbody = $("#estoque-linhas");
  const msg = $("#estoque-mensagem");

  let estado = { texto: "", marcados: [], cliente: "" };
  let itens = [];
  let marcados = new Set();
  let resultado = null;

  function mensagem(texto, erro = false) {
    msg.textContent = texto;
    msg.classList.toggle("erro", erro);
    msg.hidden = !texto;
  }

  function salvar() {
    estado.marcados = Array.from(marcados);
    estado.cliente = inCliente.value;
    if (!armazenamento.gravar(CHAVE, estado)) {
      mensagem("Atenção: não foi possível salvar no aparelho (memória cheia ou modo privado). A lista some se fechar o app.", true);
    }
  }

  function recalcular() {
    resultado = calcularCreditoEstoque(itens, marcados);
    $("#estoque-total").textContent = formatarMoeda(resultado.totalCredito);
    $("#estoque-resumo").textContent =
      `${resultado.qtdMarcados} ${resultado.qtdMarcados === 1 ? "item marcado" : "itens marcados"} de ${resultado.qtdValidos} — base ${formatarMoeda(resultado.totalBase).replace(" ", "\u00a0")}`;
    $("#estoque-parcelas").textContent = resultado.totalCredito > 0
      ? `Uso em ${CONFIG.parcelasCreditoEstoque} parcelas de ${formatarMoeda(valorParcela(resultado.totalCredito, CONFIG.parcelasCreditoEstoque))}`
      : "";
    const e = $("#estoque-erros");
    e.hidden = resultado.qtdErros === 0;
    e.textContent = resultado.qtdErros === 1 ? "1 linha com problema" : `${resultado.qtdErros} linhas com problema`;
  }

  function linhaHtml(item, i) {
    if (item.erro) {
      return `<tr class="com-erro" data-i="${i}">
        <td><input type="checkbox" disabled aria-label="Linha ${item.linha} com problema"></td>
        <td>${esc(item.descricao) || "<em>(sem descrição)</em>"}${item.ncm ? `<span class="ncm">NCM ${esc(item.ncm)}</span>` : ""}<span class="motivo-erro">Linha ${item.linha}: ${esc(item.erro)}</span></td>
        <td class="num">${esc(item.valorTexto) || "—"}</td>
        <td class="num">—</td>
      </tr>`;
    }
    const m = marcados.has(i);
    return `<tr data-i="${i}"${m ? ' class="marcado"' : ""}>
      <td><input type="checkbox" data-i="${i}"${m ? " checked" : ""} aria-label="Tem direito: ${esc(item.descricao || "linha " + item.linha)}"></td>
      <td>${esc(item.descricao)}${item.ncm ? `<span class="ncm">NCM ${esc(item.ncm)}</span>` : ""}</td>
      <td class="num">${formatarNumero(item.valor)}</td>
      <td class="num">${m ? formatarNumero(item.valor * CONFIG.creditoEstoque) : "—"}</td>
    </tr>`;
  }

  function renderizar() {
    $("#estoque-area").hidden = itens.length === 0;
    tbody.innerHTML = itens.map(linhaHtml).join("");
    recalcular();
  }

  function atualizarLinha(i) {
    const tr = tbody.querySelector(`tr[data-i="${i}"]`);
    if (!tr) return;
    const m = marcados.has(i);
    tr.classList.toggle("marcado", m);
    tr.querySelector("input").checked = m;
    tr.lastElementChild.textContent = m ? formatarNumero(itens[i].valor * CONFIG.creditoEstoque) : "—";
  }

  function carregarTexto(texto, { marcadosSalvos = [], avisar = true } = {}) {
    const r = lerListaEstoque(texto);
    itens = r.itens;
    marcados = new Set(marcadosSalvos.filter((i) => itens[i] && !itens[i].erro));
    estado.texto = texto;
    renderizar();
    if (avisar) {
      if (itens.length === 0) {
        mensagem("Nenhum item encontrado. Cole 3 colunas: Descrição, NCM e Valor total.", true);
      } else {
        const erros = itens.filter((x) => x.erro).length;
        mensagem(
          `${itens.length} ${itens.length === 1 ? "linha lida" : "linhas lidas"}` +
          (r.cabecalhoIgnorado ? " (cabeçalho ignorado)" : "") +
          (erros ? `, ${erros} com problema (em vermelho).` : ".") +
          " Agora marque os itens com direito."
        );
      }
    }
  }

  function importar(texto) {
    if (marcados.size > 0 &&
        !confirm("Isso substitui a lista atual e desmarca todos os itens. Continuar?")) return;
    carregarTexto(texto);
    salvar();
  }

  $("#estoque-ler").addEventListener("click", () => {
    const texto = inTexto.value;
    if (!texto.trim()) { mensagem("Cole a lista no campo acima primeiro.", true); inTexto.focus(); return; }
    importar(texto);
  });

  inArquivo.addEventListener("change", async () => {
    const arquivo = inArquivo.files && inArquivo.files[0];
    if (!arquivo) return;
    if (/\.xlsx?$/i.test(arquivo.name)) {
      mensagem("Arquivo do Excel não é lido direto. No Excel: Arquivo → Salvar como → CSV (separado por ponto e vírgula). Ou copie as 3 colunas e cole acima.", true);
      inArquivo.value = "";
      return;
    }
    try {
      const texto = await lerArquivoTexto(arquivo);
      inTexto.value = texto;
      importar(texto);
    } catch {
      mensagem("Não foi possível ler o arquivo.", true);
    }
    inArquivo.value = "";
  });

  tbody.addEventListener("click", (ev) => {
    const tr = ev.target.closest("tr[data-i]");
    if (!tr || tr.classList.contains("com-erro")) return;
    const i = Number(tr.dataset.i);
    if (ev.target.matches('input[type="checkbox"]')) {
      if (ev.target.checked) marcados.add(i); else marcados.delete(i);
    } else {
      if (marcados.has(i)) marcados.delete(i); else marcados.add(i);
    }
    atualizarLinha(i);
    recalcular();
    salvar();
  });

  $("#estoque-marcar").addEventListener("click", () => {
    itens.forEach((it, i) => { if (!it.erro) marcados.add(i); });
    renderizar(); salvar();
  });
  $("#estoque-desmarcar").addEventListener("click", () => {
    marcados.clear();
    renderizar(); salvar();
  });

  inCliente.addEventListener("input", salvar);

  $("#estoque-limpar").addEventListener("click", () => {
    if (!confirm("Apagar a lista, as marcações e o nome do cliente deste aparelho?")) return;
    armazenamento.apagar(CHAVE);
    estado = { texto: "", marcados: [], cliente: "" };
    itens = []; marcados.clear();
    inTexto.value = ""; inCliente.value = "";
    renderizar();
    mensagem("Tudo limpo.");
  });

  telas.estoque = {
    texto() {
      if (!resultado || itens.length === 0) return "";
      const cliente = inCliente.value.trim();
      return [
        `Crédito presumido de CBS sobre estoque de abertura (${CONFIG.dataBaseEstoque})`,
        cliente ? `Cliente: ${cliente}` : null,
        `Itens marcados: ${resultado.qtdMarcados} de ${resultado.qtdValidos}`,
        `Base: ${formatarMoeda(resultado.totalBase)} × ${formatarPercentual(resultado.percentual)}`,
        `Crédito total: ${formatarMoeda(resultado.totalCredito)}`,
        resultado.totalCredito > 0 ? `Uso em ${CONFIG.parcelasCreditoEstoque} parcelas de ${formatarMoeda(valorParcela(resultado.totalCredito, CONFIG.parcelasCreditoEstoque))} — apropriar até ${CONFIG.prazoCreditoEstoque}` : null,
        AVISO_TEXTO
      ].filter(Boolean).join("\n");
    },
    impressao() {
      const r = resultado || calcularCreditoEstoque([], []);
      const cliente = inCliente.value.trim();
      const marcadosItens = r.itens.filter((x) => x.marcado);
      const corpo = marcadosItens.length
        ? marcadosItens.map((x) => `<tr>
            <td>${esc(x.descricao)}</td><td>${esc(x.ncm)}</td>
            <td class="num">${formatarMoeda(x.valor)}</td><td class="num">${formatarMoeda(x.credito)}</td>
          </tr>`).join("")
        : `<tr><td colspan="4">Nenhum item marcado.</td></tr>`;
      return `
        <h1>Memória de cálculo — Crédito presumido de CBS sobre estoque de abertura</h1>
        <p><strong>Cliente:</strong> ${esc(cliente) || "—"}</p>
        <p><strong>Data-base do inventário:</strong> ${esc(CONFIG.dataBaseEstoque)}</p>
        <p><strong>Percentual aplicado:</strong> ${esc(formatarPercentual(r.percentual))} sobre o valor dos itens marcados</p>
        <p class="destaque">Crédito total: ${esc(formatarMoeda(r.totalCredito))}</p>
        <p><strong>Utilização:</strong> ${CONFIG.parcelasCreditoEstoque} parcelas mensais de ${esc(formatarMoeda(valorParcela(r.totalCredito, CONFIG.parcelasCreditoEstoque)))} · <strong>Prazo para apropriar:</strong> até ${esc(CONFIG.prazoCreditoEstoque)}</p>
        <table>
          <thead><tr><th>Descrição</th><th>NCM</th><th class="num">Valor</th><th class="num">Crédito</th></tr></thead>
          <tbody>${corpo}</tbody>
          <tfoot><tr>
            <td colspan="2">Totais — ${r.qtdMarcados} ${r.qtdMarcados === 1 ? "item" : "itens"} de ${r.qtdValidos}</td>
            <td class="num">${formatarMoeda(r.totalBase)}</td>
            <td class="num">${formatarMoeda(r.totalCredito)}</td>
          </tr></tfoot>
        </table>
        <p><em>Crédito do item = valor × ${esc(formatarPercentual(r.percentual))}. Valores por item arredondados para exibição; o total é calculado sobre a base sem arredondamento.</em></p>
        ${r.qtdErros ? `<p><em>${r.qtdErros} ${r.qtdErros === 1 ? "linha da lista foi ignorada" : "linhas da lista foram ignoradas"} por valor inválido.</em></p>` : ""}
        ${rodapeImpressao()}`;
    },
    excel() {
      if (!resultado || itens.length === 0) return "";
      const linhas = [["Descrição", "NCM", "Valor", "Tem direito", "Crédito"]];
      resultado.itens.forEach((x) => {
        if (x.erro) return;
        linhas.push([x.descricao, x.ncm, formatarNumero(x.valor), x.marcado ? "Sim" : "Não", x.marcado ? formatarNumero(x.credito) : ""]);
      });
      linhas.push(["Total marcado", "", formatarNumero(resultado.totalBase), "", formatarNumero(resultado.totalCredito)]);
      return paraExcel(linhas);
    }
  };

  $("#estoque-prazo").textContent =
    `O crédito deve ser apropriado até ${CONFIG.prazoCreditoEstoque} e é usado em ${CONFIG.parcelasCreditoEstoque} parcelas mensais, só para abater CBS. ` +
    `Itens importados têm outra base (PIS/Cofins-Importação pago) — deixe-os desmarcados e calcule à parte.`;

  // Recupera a lista salva neste aparelho
  const salvo = armazenamento.ler(CHAVE);
  if (salvo && typeof salvo.texto === "string" && salvo.texto.trim()) {
    estado = { texto: salvo.texto, marcados: [], cliente: salvo.cliente || "" };
    inTexto.value = salvo.texto;
    inCliente.value = estado.cliente;
    carregarTexto(salvo.texto, { marcadosSalvos: Array.isArray(salvo.marcados) ? salvo.marcados : [], avisar: false });
  } else {
    renderizar();
  }
})();

/* =================================================================== */
/* Lista de preços                                                      */
/* =================================================================== */

(function telaLista() {
  const CHAVE = "reformaFacil.lista.v1";
  const inTexto = $("#lista-texto");
  const inArquivo = $("#lista-arquivo");
  const tbody = $("#lista-linhas");
  const msg = $("#lista-mensagem");
  const botoesRegime = $$("[data-regime-lista]");
  let regime = "real";
  let texto = "";
  let resultado = null;
  const reducao = controleReducao($('[data-reducao="lista"]'), () => { calcular(); salvar(); });

  function mensagem(t, erro = false) {
    msg.textContent = t;
    msg.classList.toggle("erro", erro);
    msg.hidden = !t;
  }

  function salvar() {
    armazenamento.gravar(CHAVE, { texto, regime, reducao: reducao.estado() });
  }

  function calcular() {
    const { itens } = lerListaPrecos(texto);
    resultado = itens.length ? calcularListaPrecos(itens, regime, { reducao: reducao.valor() }) : null;
    $("#lista-area").hidden = !resultado;
    if (!resultado) { tbody.innerHTML = ""; return; }

    $("#lista-variacao").textContent = formatarPercentualComSinal(resultado.variacaoMedia);
    $("#lista-resumo").textContent =
      `${resultado.qtdValidos} ${resultado.qtdValidos === 1 ? "preço convertido" : "preços convertidos"} · ${NOMES_REGIME[regime]}: ` +
      `PIS/Cofins ${formatarPercentual(CONFIG.pisCofins[regime])} → CBS ${formatarPercentual(aliquotaEfetiva("aliqCbs", CONFIG.cbs))} + IBS ${formatarPercentual(aliquotaEfetiva("aliqIbs", CONFIG.ibs))}` +
      (reducao.descricao() ? ` · ${reducao.descricao()}` : "");
    const e = $("#lista-erros");
    e.hidden = resultado.qtdErros === 0;
    e.textContent = resultado.qtdErros === 1 ? "1 linha com problema (fora da conta)" : `${resultado.qtdErros} linhas com problema (fora da conta)`;
    $("#lista-alerta").hidden = !(resultado.variacaoMedia > LIMITE_ALERTA);

    let visiveis = resultado.itens;
    let escondidos = 0;
    if (!temPlano()) {
      let validosVistos = 0;
      visiveis = resultado.itens.filter((x) => x.erro || ++validosVistos <= LIMITE_GRATIS);
      escondidos = resultado.qtdValidos - Math.min(resultado.qtdValidos, LIMITE_GRATIS);
    }
    tbody.innerHTML = visiveis.map((x) => x.erro
      ? `<tr class="com-erro"><td>${esc(x.descricao) || "<em>(sem descrição)</em>"}<span class="motivo-erro">Linha ${x.linha}: ${esc(x.erro)}</span></td>
          <td class="num">${esc(x.precoTexto)}</td><td class="num">—</td></tr>`
      : `<tr><td>${esc(x.descricao) || `<em>Linha ${x.linha}</em>`}</td>
          <td class="num">${formatarNumero(x.preco)}</td>
          <td class="num"><strong>${formatarNumero(x.resultado.precoNovo)}</strong><span class="variacao">${formatarPercentualComSinal(x.resultado.diferencaPct)}</span></td></tr>`
    ).join("") + (escondidos > 0
      ? `<tr class="linha-plano"><td colspan="3">+ ${escondidos} ${escondidos === 1 ? "preço" : "preços"} — <a href="#plano">converta a lista inteira no Plano Profissional</a></td></tr>`
      : "");
  }

  function aliquotaEfetiva(campo, padrao) {
    const item = resultado && resultado.itens.find((x) => !x.erro);
    return item ? item.resultado[campo] : padrao;
  }

  function converter(t) {
    texto = t;
    calcular();
    salvar();
    if (!resultado) { mensagem("Nenhum preço encontrado. Cole 2 colunas: Produto e Preço atual.", true); return; }
    mensagem(`${resultado.qtdValidos} ${resultado.qtdValidos === 1 ? "preço convertido" : "preços convertidos"}.` +
      (resultado.qtdErros ? ` ${resultado.qtdErros} com problema (em vermelho).` : "") +
      " Use “Copiar para Excel” para levar a tabela nova para a planilha.");
  }

  botoesRegime.forEach((b) => b.addEventListener("click", () => {
    regime = b.dataset.regimeLista;
    botoesRegime.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    calcular();
    salvar();
  }));

  $("#lista-ler").addEventListener("click", () => {
    if (!inTexto.value.trim()) { mensagem("Cole a lista no campo acima primeiro.", true); inTexto.focus(); return; }
    converter(inTexto.value);
  });

  inArquivo.addEventListener("change", async () => {
    const arquivo = inArquivo.files && inArquivo.files[0];
    if (!arquivo) return;
    if (/\.xlsx?$/i.test(arquivo.name)) {
      mensagem("Arquivo do Excel não é lido direto. No Excel: Arquivo → Salvar como → CSV (separado por ponto e vírgula). Ou copie as colunas e cole acima.", true);
    } else {
      try {
        const t = await lerArquivoTexto(arquivo);
        inTexto.value = t;
        converter(t);
      } catch {
        mensagem("Não foi possível ler o arquivo.", true);
      }
    }
    inArquivo.value = "";
  });

  $("#lista-limpar").addEventListener("click", () => {
    if (!confirm("Apagar a lista de preços deste aparelho?")) return;
    armazenamento.apagar(CHAVE);
    texto = ""; inTexto.value = "";
    calcular();
    mensagem("Tudo limpo.");
  });

  const validos = () => {
    const v = resultado ? resultado.itens.filter((x) => !x.erro) : [];
    return temPlano() ? v : v.slice(0, LIMITE_GRATIS);
  };

  telas.lista = {
    aoMostrar() {
      if (reducaoPendente && reducaoPendente.destino === "lista") {
        reducao.definir(reducaoPendente);
        reducaoPendente = null;
      }
    },
    texto() {
      const v = validos();
      if (!v.length) return "";
      const LIMITE = 40;
      const linhas = v.slice(0, LIMITE).map((x) =>
        `${x.descricao || "Linha " + x.linha}: ${formatarMoeda(x.preco)} → ${formatarMoeda(x.resultado.precoNovo)}`);
      return [
        `Preços novos com CBS/IBS (${NOMES_REGIME[regime]})`,
        reducao.descricao() || null,
        ...linhas,
        v.length > LIMITE ? `… e mais ${v.length - LIMITE} itens (veja o PDF).` : null,
        `Variação média: ${formatarPercentualComSinal(resultado.variacaoMedia)}`,
        AVISO_TEXTO
      ].filter(Boolean).join("\n");
    },
    excel() {
      const v = validos();
      if (!v.length) return "";
      return paraExcel([
        ["Produto", "Preço atual", "Valor sem tributo", "CBS", "IBS", "Preço novo", "Diferença %"],
        ...v.map((x) => [
          x.descricao, formatarNumero(x.preco), formatarNumero(x.resultado.liquido), formatarNumero(x.resultado.cbs),
          formatarNumero(x.resultado.ibs), formatarNumero(x.resultado.precoNovo),
          formatarPercentual(x.resultado.diferencaPct, { fixo: true })
        ])
      ]);
    },
    impressao() {
      const v = validos();
      return `
        <h1>Lista de preços com CBS/IBS</h1>
        <p><strong>Regime atual:</strong> ${esc(NOMES_REGIME[regime])} (PIS/Cofins ${esc(formatarPercentual(CONFIG.pisCofins[regime]))}) →
          CBS ${esc(formatarPercentual(CONFIG.cbs))} + IBS ${esc(formatarPercentual(CONFIG.ibs))}</p>
        ${reducao.descricao() ? `<p><strong>Tratamento (cClassTrib):</strong> ${esc(reducao.descricao())}</p>` : ""}
        ${resultado ? `<p class="destaque">Variação média: ${esc(formatarPercentualComSinal(resultado.variacaoMedia))}</p>` : ""}
        <table>
          <thead><tr><th>Produto</th><th class="num">Preço atual</th><th class="num">Valor sem tributo</th><th class="num">CBS</th><th class="num">IBS</th><th class="num">Preço novo</th><th class="num">Dif.</th></tr></thead>
          <tbody>${v.length ? v.map((x) => `<tr>
            <td>${esc(x.descricao || "Linha " + x.linha)}</td>
            <td class="num">${formatarMoeda(x.preco)}</td>
            <td class="num">${formatarMoeda(x.resultado.liquido)}</td>
            <td class="num">${formatarMoeda(x.resultado.cbs)}</td>
            <td class="num">${formatarMoeda(x.resultado.ibs)}</td>
            <td class="num"><strong>${formatarMoeda(x.resultado.precoNovo)}</strong></td>
            <td class="num">${formatarPercentualComSinal(x.resultado.diferencaPct)}</td>
          </tr>`).join("") : `<tr><td colspan="7">Nenhum preço.</td></tr>`}</tbody>
        </table>
        <p><em>Preço novo = preço atual × (1 − PIS/Cofins) + CBS + IBS sobre esse valor. Não considera créditos das compras, que podem reduzir o custo real.</em></p>
        ${rodapeImpressao()}`;
    }
  };

  // Recupera a última lista deste aparelho
  const salvo = armazenamento.ler(CHAVE);
  if (salvo && typeof salvo.texto === "string" && salvo.texto.trim()) {
    texto = salvo.texto;
    inTexto.value = texto;
    if (salvo.regime === "presumido") {
      regime = "presumido";
      botoesRegime.forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.regimeLista === "presumido")));
    }
    if (salvo.reducao) reducao.definir(salvo.reducao, false);
  }
  calcular();
})();

/* =================================================================== */
/* Plano Profissional (venda por Pix)                                   */
/* =================================================================== */

(function telaPlano() {
  const msg = $("#plano-mensagem");
  const botoes = $$("[data-plano]");
  let plano = "anual";
  const valor = () => (plano === "anual" ? VENDA.precoAnual : VENDA.precoMensal);

  function mensagem(t, erro = false) {
    msg.textContent = t;
    msg.classList.toggle("erro", erro);
    msg.hidden = !t;
  }

  function atualizarZap() {
    const zap = String(VENDA.whatsapp || "").replace(/\D/g, "");
    // Número com código do país (12+ dígitos) vai como está; só DDD + número recebe o 55 do Brasil.
    const numero = zap ? (zap.length >= 12 ? zap : "55" + zap) : "";
    const texto = `Olá! Paguei o Plano Profissional ${plano} do Reforma Contábil (${formatarMoeda(valor())}). Segue o comprovante. Meu nome/escritório: `;
    $("#plano-zap").hidden = !numero;
    if (numero) $("#plano-zap").href = `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
    const email = String(VENDA.email || "").trim();
    $("#plano-email").hidden = !email;
    if (email) {
      const assunto = `Comprovante — Plano Profissional ${plano} do Reforma Contábil`;
      const corpo = `${texto}\n\n(Anexe o comprovante do Pix. O código de acesso chega como resposta a este e-mail.)`;
      $("#plano-email").href = `mailto:${email}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo)}`;
    }
    $("#plano-contato-ajuda").textContent = email && numero
      ? "Você recebe o código de acesso por e-mail ou WhatsApp, pelo canal que usou."
      : numero ? "Você recebe o código de acesso pelo WhatsApp." : "Você recebe o código de acesso por e-mail, em resposta ao comprovante.";
  }

  if (VENDA.precoAnual) {
    const cheio = (VENDA.precoMensal || 0) * 12;
    const desconto = cheio > VENDA.precoAnual ? Math.round((1 - VENDA.precoAnual / cheio) * 100) : 0;
    $("#preco-anual").textContent = `${formatarMoeda(VENDA.precoAnual)}\n${formatarMoeda(VENDA.precoAnual / 12)}/mês`
      + (desconto ? `\n${desconto}% off` : "");
  }
  if (VENDA.precoMensal) $("#preco-mensal").textContent = formatarMoeda(VENDA.precoMensal);
  if (VENDA.pixChave) {
    const chave = normalizarChavePix(VENDA.pixChave);
    const cel = chave.match(/^\+55(\d{2})(\d{4,5})(\d{4})$/);
    const exibir = cel ? `celular (${cel[1]}) ${cel[2]}-${cel[3]}` : chave;
    $("#plano-chave").textContent = `Ou faça um Pix para a chave ${exibir}${VENDA.pixNome ? ` (${VENDA.pixNome})` : ""}.`;
  }
  atualizarZap();

  botoes.forEach((b) => b.addEventListener("click", () => {
    plano = b.dataset.plano;
    botoes.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    atualizarZap();
  }));

  $("#plano-pix").addEventListener("click", (ev) => {
    try {
      const pix = montarPixCopiaECola({ chave: VENDA.pixChave, nome: VENDA.pixNome, cidade: VENDA.pixCidade, valor: valor() });
      copiarComFeedback(ev.currentTarget, pix);
      mensagem(`Pix de ${formatarMoeda(valor())} copiado. Cole no app do seu banco em "Pix copia e cola".`);
    } catch {
      mensagem("O Pix ainda não foi configurado pelo dono do app.", true);
    }
  });

  $("#plano-ativar").addEventListener("click", async () => {
    const codigo = $("#plano-codigo").value.trim();
    if (!codigo) { mensagem("Cole o código que você recebeu.", true); return; }
    const r = await verificarLicenca(codigo, VENDA.chavePublica, hojeIso());
    if (!r.ok) { mensagem(r.motivo || "Código inválido.", true); return; }
    if (!armazenamento.gravar(CHAVE_LICENCA, codigo.replace(/\s+/g, ""))) {
      mensagem("Não foi possível salvar neste aparelho (modo privado?).", true);
      return;
    }
    location.hash = "#";
    location.reload();
  });

  $("#plano-remover").addEventListener("click", () => {
    if (!confirm("Remover o código de acesso deste aparelho?")) return;
    armazenamento.apagar(CHAVE_LICENCA);
    location.reload();
  });

  telas.plano = {
    aoMostrar() {
      $("#plano-motivo").textContent = motivoPlano;
      $("#plano-motivo").hidden = !motivoPlano;
      motivoPlano = "";
      mensagem("");
      const ativo = COBRANCA_ATIVA && LICENCA && LICENCA.ok;
      $("#plano-ativo").hidden = !ativo;
      const renovar = Boolean(ativo) && Boolean(avisoVencimento(LICENCA.validade, hojeIso()));
      $("#plano-venda").hidden = (Boolean(ativo) && !renovar) || !COBRANCA_ATIVA;
      if (ativo) {
        $("#plano-ativo-info").textContent = (LICENCA.validade >= "2090-01-01"
          ? `Para: ${LICENCA.nome} · sem prazo de validade`
          : `Para: ${LICENCA.nome} · válido até ${dataBr(LICENCA.validade)}`) +
          (renovar ? " · Para renovar, pague abaixo e cole o código novo." : "");
      } else if (!COBRANCA_ATIVA) {
        mensagem("Tudo liberado: este app ainda não cobra pelo Plano Profissional.");
      } else if (LICENCA && !LICENCA.ok) {
        mensagem(LICENCA.motivo || "O código deste aparelho não vale mais.", true);
      }
    }
  };
})();

/* =================================================================== */
/* Gerar código de acesso (página do dono: #licencas)                   */
/* =================================================================== */

(function telaLicencas() {
  const CHAVE_PRIVADA = "reformaFacil.chavePrivada.v1";
  const inChave = $("#lic-chave");
  const inLembrar = $("#lic-lembrar");
  const msg = $("#lic-mensagem");
  const botoes = $$("[data-validade]");
  let validadeTipo = "ano";

  function mensagem(t, erro = false) {
    msg.textContent = t;
    msg.classList.toggle("erro", erro);
    msg.hidden = !t;
  }

  function calcularValidade() {
    const d = new Date();
    if (validadeTipo === "vitalicio") return "2099-12-31";
    if (validadeTipo === "mes") d.setDate(d.getDate() + 31);
    else d.setFullYear(d.getFullYear() + 1);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  const salva = armazenamento.ler(CHAVE_PRIVADA);
  if (salva) { inChave.value = salva; inLembrar.checked = true; }

  botoes.forEach((b) => b.addEventListener("click", () => {
    validadeTipo = b.dataset.validade;
    botoes.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  }));

  inLembrar.addEventListener("change", () => {
    if (inLembrar.checked) armazenamento.gravar(CHAVE_PRIVADA, inChave.value.trim());
    else armazenamento.apagar(CHAVE_PRIVADA);
  });

  $("#lic-gerar").addEventListener("click", async () => {
    const chave = inChave.value.trim();
    const nome = $("#lic-nome").value.trim();
    if (!chave) { mensagem("Cole a chave privada.", true); return; }
    if (!nome) { mensagem("Informe o nome do cliente.", true); return; }
    try {
      const validade = calcularValidade();
      const codigo = await gerarLicenca({ nome, validade }, chave);
      const conf = await verificarLicenca(codigo, VENDA.chavePublica, hojeIso());
      if (!conf.ok) { mensagem("Esta chave privada não combina com a chave pública do app (config.js).", true); return; }
      if (inLembrar.checked) armazenamento.gravar(CHAVE_PRIVADA, chave);
      const validadeTexto = validade === "2099-12-31" ? "sem prazo de validade" : `válido até ${dataBr(validade)}`;
      $("#lic-info").textContent = `Código para ${nome} — ${validadeTexto}`;
      $("#lic-codigo").value = codigo;
      const endereco = location.href.split("#")[0];
      const texto = `Olá, ${nome}! Seu código do Plano Profissional do Reforma Contábil (${validadeTexto}):\n\n${codigo}\n\nComo ativar: abra ${endereco}#plano , cole o código e toque em Ativar.`;
      $("#lic-zap").href = "https://wa.me/?text=" + encodeURIComponent(texto);
      $("#lic-email").href = `mailto:?subject=${encodeURIComponent("Seu código do Reforma Contábil")}&body=${encodeURIComponent(texto)}`;
      $("#lic-resultado").hidden = false;
      mensagem("");
    } catch {
      mensagem("Chave privada inválida. Confira se colou o texto inteiro.", true);
    }
  });

  $("#lic-copiar").addEventListener("click", (ev) => copiarComFeedback(ev.currentTarget, $("#lic-codigo").value));

  telas.licencas = {};
  telas.sobre = {};
})();

/* =================================================================== */
/* Tela 3 — Achar o código                                              */
/* =================================================================== */

(function telaCodigo() {
  const inBusca = $("#codigo-busca");
  const lista = $("#codigo-resultados");
  const msg = $("#codigo-mensagem");
  const acoes = $('[data-acoes="codigo"]');
  let tabela = null;
  let versaoTabela = "";
  let resultados = [];
  let carregando = null;

  function mensagem(texto, erro = false) {
    msg.textContent = texto;
    msg.classList.toggle("erro", erro);
    msg.hidden = !texto;
  }

  function carregarTabela() {
    if (carregando) return carregando;
    carregando = fetch("data/cclasstrib.json")
      .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then((dados) => {
        const itens = Array.isArray(dados) ? dados : (dados.itens || []);
        tabela = itens.map((x) => ({
          ...x,
          reducao: x.reducao || descreverReducao(x.pRedIBS, x.pRedCBS),
          _busca: normalizarTexto(`${x.nome || ""} ${x.descricao || ""}`)
        }));
        versaoTabela = (!Array.isArray(dados) && dados.versao) || "versão não informada";
        const exemplo = (!Array.isArray(dados) && dados.exemplo) || itens.some((x) => /EXEMPLO/.test(x.descricao || ""));
        $("#codigo-exemplo").hidden = !exemplo;
        $("#codigo-versao-tabela").textContent = `Tabela cClassTrib: ${versaoTabela} (${tabela.length} códigos)`;
        buscar();
      })
      .catch(() => {
        carregando = null;
        $("#codigo-versao-tabela").textContent = "Tabela cClassTrib: não carregada";
        mensagem("Não foi possível carregar a tabela de códigos. Abra o app com internet uma vez para guardar a tabela no aparelho.", true);
      });
    return carregando;
  }

  function textoCartao(x) {
    return [
      `cClassTrib ${x.cclasstrib} — CST ${x.cst}`,
      x.nome && x.nome !== x.descricao ? x.nome : null,
      x.descricao,
      `Redução: ${x.reducao}`,
      x.fundamento ? `Fundamento: ${x.fundamento}` : null
    ].filter(Boolean).join("\n");
  }

  function cartaoHtml(x, i) {
    return `<article class="cartao">
      <p class="cartao-codigo">${esc(x.cclasstrib)} <small>cClassTrib</small></p>
      <dl>
        <dt>CST</dt><dd>${esc(x.cst)}</dd>
        <dt>Descrição</dt><dd>${x.nome && x.nome !== x.descricao ? `<strong>${esc(x.nome)}</strong><br>` : ""}${esc(x.descricao)}</dd>
        <dt>Redução</dt><dd>${esc(x.reducao)}</dd>
        ${x.fundamento ? `<dt>Fundamento legal</dt><dd>${esc(x.fundamento)}</dd>` : ""}
      </dl>
      <div class="linha-botoes">
        <button type="button" class="botao" data-copiar-cartao="${i}">Copiar</button>
        <button type="button" class="botao" data-favorito="${i}" aria-pressed="${favoritos.includes(x.cclasstrib)}">${favoritos.includes(x.cclasstrib) ? "★ Salvo" : "☆ Salvar"}</button>
      </div>
      <div class="linha-botoes linha-usar">
        <button type="button" class="botao" data-usar="preco" data-indice="${i}">Usar no Preço novo</button>
        <button type="button" class="botao" data-usar="lista" data-indice="${i}">Usar na Lista</button>
      </div>
    </article>`;
  }

  const CHAVE_FAVORITOS = "reformaFacil.favoritos.v1";
  let favoritos = armazenamento.ler(CHAVE_FAVORITOS) || [];
  if (!Array.isArray(favoritos)) favoritos = [];

  function buscar() {
    if (!tabela) return;
    const termo = inBusca.value.trim();
    resultados = termo
      ? buscarCodigos(tabela, termo, 20)
      : favoritos.map((c) => tabela.find((x) => x.cclasstrib === c)).filter(Boolean);
    lista.innerHTML = (!termo && resultados.length ? '<p class="titulo-favoritos">Seus códigos salvos</p>' : "") +
      resultados.map(cartaoHtml).join("");
    acoes.hidden = resultados.length === 0;
    if (!termo) mensagem(resultados.length ? "" : "Dica: toque em ☆ Salvar nos códigos que você mais usa. Eles aparecem aqui.");
    else if (resultados.length === 0) mensagem("Nada encontrado. Tente outra palavra ou só o começo do código.");
    else mensagem(resultados.length === 20 ? "Mostrando os 20 primeiros. Digite mais palavras para refinar." : `${resultados.length} ${resultados.length === 1 ? "resultado" : "resultados"}.`);
  }

  inBusca.addEventListener("input", buscar);
  lista.addEventListener("click", (ev) => {
    const usar = ev.target.closest("[data-usar]");
    if (usar) {
      const x = resultados[Number(usar.dataset.indice)];
      reducaoPendente = {
        destino: usar.dataset.usar,
        cbs: Number(x.pRedCBS) || 0,
        ibs: Number(x.pRedIBS) || 0,
        codigo: x.cclasstrib,
        texto: x.descricao,
      };
      location.hash = "#" + usar.dataset.usar;
      return;
    }
    const fav = ev.target.closest("[data-favorito]");
    if (fav) {
      const x = resultados[Number(fav.dataset.favorito)];
      favoritos = alternarFavorito(favoritos, x.cclasstrib);
      armazenamento.gravar(CHAVE_FAVORITOS, favoritos);
      const salvo = favoritos.includes(x.cclasstrib);
      fav.textContent = salvo ? "★ Salvo" : "☆ Salvar";
      fav.setAttribute("aria-pressed", String(salvo));
      return;
    }
    const b = ev.target.closest("[data-copiar-cartao]");
    if (!b) return;
    copiarComFeedback(b, textoCartao(resultados[Number(b.dataset.copiarCartao)]) + "\n" + AVISO_TEXTO);
  });

  telas.codigo = {
    aoMostrar() { carregarTabela(); },
    texto() {
      if (!resultados.length) return "";
      return resultados.map(textoCartao).join("\n\n") + `\n\nTabela cClassTrib: ${versaoTabela}\n` + AVISO_TEXTO;
    },
    impressao() {
      const termo = inBusca.value.trim();
      return `
        <h1>Classificação tributária (cClassTrib)</h1>
        <p><strong>Busca:</strong> ${esc(termo) || "—"} · <strong>Tabela:</strong> ${esc(versaoTabela)}</p>
        ${resultados.length ? resultados.map((x) => `<div class="cartao-impressao">
          <p><strong>cClassTrib ${esc(x.cclasstrib)}</strong> — CST ${esc(x.cst)}</p>
          ${x.nome && x.nome !== x.descricao ? `<p><strong>${esc(x.nome)}</strong></p>` : ""}
          <p>${esc(x.descricao)}</p>
          <p><strong>Redução:</strong> ${esc(x.reducao)}</p>
          ${x.fundamento ? `<p><strong>Fundamento:</strong> ${esc(x.fundamento)}</p>` : ""}
        </div>`).join("") : "<p>Nenhum resultado.</p>"}
        ${rodapeImpressao()}`;
    }
  };
})();

/* =================================================================== */
/* NCM com redução? (Anexos I a XV da LC 214/2025)                      */
/* =================================================================== */

(function telaNcm() {
  const inBusca = $("#ncm-busca");
  const caixa = $("#ncm-resultados");
  const acoes = $('[data-acoes="ncm"]');
  let dados = null;
  let tabela = [];
  let carregando = null;
  let resultados = [];

  function mensagem(t) { $("#ncm-mensagem").textContent = t; $("#ncm-mensagem").hidden = !t; }

  function carregar() {
    if (dados || carregando) return carregando;
    carregando = Promise.all([
      fetch("data/anexos-lc214.json").then((r) => { if (!r.ok) throw new Error(); return r.json(); }),
      fetch("data/cclasstrib.json").then((r) => (r.ok ? r.json() : [])).catch(() => []),
    ]).then(([d, t]) => {
      dados = d;
      tabela = Array.isArray(t) ? t : (t.itens || []);
      const n = d.anexos.reduce((s, a) => s + a.itens.length, 0);
      $("#ncm-fonte").innerHTML = `Anexos I a XV da <a href="${esc(d.url)}#anexo1" target="_blank" rel="noopener">LC 214/2025</a> (${n} itens com redução), versão de ${esc(dataBr(d.baixadoEm))}.`;
      buscar();
    }).catch(() => {
      carregando = null;
      mensagem("Não foi possível carregar os anexos. Abra o app com internet uma vez para guardar no aparelho.");
    });
    return carregando;
  }

  const textoReducao = (a) => (a.reducao === 100 ? "Alíquota zero (redução de 100%)" : `Redução de ${a.reducao}%`);

  function info(r) {
    const codigos = cclasstribDoAnexo(tabela, r.anexo.romano);
    return { codigos, principal: codigos[0] || null };
  }

  function textoResultado(r) {
    const { codigos } = info(r);
    return [
      `Anexo ${r.anexo.romano} da LC 214/2025 — ${textoReducao(r.anexo)}${r.anexo.artigo ? ` (art. ${r.anexo.artigo})` : ""}`,
      `Item ${r.item.item}: ${r.item.texto}`,
      codigos.length ? `cClassTrib: ${codigos.map((c) => c.cclasstrib).join(", ")}` : null,
      r.item.ressalva ? "Atenção: confira as condições do texto do item." : null,
    ].filter(Boolean).join("\n");
  }

  function cartao(r, i) {
    const { codigos } = info(r);
    return `<article class="cartao cartao-ncm">
      <p class="selo-reducao">${esc(textoReducao(r.anexo))}</p>
      <p class="cartao-codigo">Anexo ${esc(r.anexo.romano)} <small>item ${esc(r.item.item)}</small></p>
      <p class="contexto-lei">${esc(r.anexo.titulo)}</p>
      ${r.item.grupo ? `<p class="contexto-lei">${esc(r.item.grupo)}</p>` : ""}
      <p class="trecho-lei">${esc(r.item.texto)}</p>
      ${r.item.ressalva ? '<p class="aviso-ncm">Confira as condições do texto (ex.: “exceto”, “em conformidade com…”).</p>' : ""}
      <dl>
        ${r.anexo.artigo ? `<dt>Artigo</dt><dd>Art. ${esc(r.anexo.artigo)} da LC 214/2025</dd>` : ""}
        ${codigos.length ? `<dt>cClassTrib</dt><dd>${codigos.map((c) => `<strong>${esc(c.cclasstrib)}</strong> — ${esc(c.descricao)}`).join("<br>")}</dd>` : ""}
      </dl>
      <div class="linha-botoes">
        <button type="button" class="botao" data-ncm-usar="${i}">Usar no Preço novo</button>
        <button type="button" class="botao" data-ncm-artigo="${i}"${r.anexo.artigo ? "" : " disabled"}>Ver o artigo</button>
      </div>
      <button type="button" class="botao botao-largo" data-ncm-copiar="${i}">Copiar</button>
    </article>`;
  }

  function buscar() {
    if (!dados) return;
    const termo = inBusca.value.trim();
    resultados = termo ? buscarNosAnexos(dados.anexos, termo, 30) : [];
    caixa.innerHTML = resultados.map(cartao).join("");
    acoes.hidden = resultados.length === 0;
    const digitos = termo.replace(/[\s.\-/]/g, "");
    if (!termo) mensagem("");
    else if (!resultados.length && /^\d{4,9}$/.test(digitos)) {
      mensagem(`O código ${termo} não aparece nos anexos de redução (I a XV) da LC 214/2025. Em regra, tributação integral — mas confira regimes específicos (combustíveis, imóveis, serviços financeiros etc.) em Consultar a lei.`);
    } else if (!resultados.length) mensagem("Nada encontrado. Tente o NCM (ex.: 1006.30.21) ou outra palavra.");
    else mensagem(`${resultados.length} ${resultados.length === 1 ? "item encontrado" : "itens encontrados"}${resultados.length === 30 ? " (os 30 primeiros)" : ""}.`);
  }

  let espera = null;
  inBusca.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(buscar, 200); });
  $("#ncm-exemplos").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-ncm-exemplo]");
    if (b) { inBusca.value = b.dataset.ncmExemplo; buscar(); }
  });
  caixa.addEventListener("click", (ev) => {
    const usar = ev.target.closest("[data-ncm-usar]");
    if (usar) {
      const r = resultados[Number(usar.dataset.ncmUsar)];
      const { principal } = info(r);
      reducaoPendente = {
        destino: "preco",
        cbs: r.anexo.reducao,
        ibs: r.anexo.reducao,
        codigo: principal ? principal.cclasstrib : null,
        texto: principal ? principal.descricao : `Anexo ${r.anexo.romano} da LC 214/2025`,
      };
      location.hash = "#preco";
      return;
    }
    const art = ev.target.closest("[data-ncm-artigo]");
    if (art) {
      leiPendente = resultados[Number(art.dataset.ncmArtigo)].anexo.artigo;
      location.hash = "#lei";
      return;
    }
    const cop = ev.target.closest("[data-ncm-copiar]");
    if (cop) copiarComFeedback(cop, textoResultado(resultados[Number(cop.dataset.ncmCopiar)]) + "\n" + AVISO_TEXTO);
  });

  // ---- Vários produtos de uma vez ----
  let lote = null;
  function msgLote(t, erro = false) { const m = $("#lote-mensagem"); m.textContent = t; m.hidden = !t; m.classList.toggle("erro", erro); }
  const ncmBr = (c) => (c.length === 8 ? `${c.slice(0, 4)}.${c.slice(4, 6)}.${c.slice(6)}` : c);
  async function classificar(linhas) {
    await carregar();
    if (!dados) return;
    lote = classificarLote(linhas, dados.anexos, tabela);
    const r = lote.resumo;
    $("#lote-excel").hidden = !r.total;
    if (!r.total) { $("#lote-resultado").innerHTML = ""; msgLote("Não achei nenhum NCM. Confira se a planilha tem uma coluna com o NCM (ex.: 1006.30.21).", true); return; }
    msgLote(`${r.total} ${r.total === 1 ? "produto" : "produtos"}: ${r.zero} com alíquota zero, ${r.sessenta} com redução de 60%, ${r.trinta} com 30% e ${r.cheia} com alíquota cheia.${r.semNcm ? ` ${r.semNcm} ${r.semNcm === 1 ? "linha sem NCM ficou" : "linhas sem NCM ficaram"} de fora.` : ""}`);
    const mostrar = lote.itens.filter((x) => x.reducao).slice(0, 50);
    $("#lote-resultado").innerHTML = mostrar.length ? `<ul class="lista-lote">${mostrar.map((x) =>
      `<li><strong>${esc(x.reducao === 100 ? "Zero" : x.reducao + "%")}</strong> ${esc(ncmBr(x.ncm))} ${esc(x.descricao)} <small>Anexo ${esc(x.anexo)}, item ${esc(x.item)}${x.cclasstrib.length ? ` · ${esc(x.cclasstrib[0])}` : ""}${x.ressalva ? " · conferir condições" : ""}</small></li>`).join("")}</ul>
      ${lote.itens.filter((x) => x.reducao).length > 50 ? '<p class="ajuda">A lista completa está na planilha.</p>' : ""}` : "";
  }
  $("#lote-arquivo").addEventListener("change", async (ev) => {
    const arq = ev.target.files && ev.target.files[0];
    if (!arq) return;
    msgLote("Lendo a planilha…");
    try {
      const linhas = /\.xlsx$/i.test(arq.name) ? await lerXlsx(new Uint8Array(await arq.arrayBuffer())) : lerTextoTabela(await arq.text());
      await classificar(linhas);
    } catch {
      msgLote("Não consegui ler este arquivo. Salve como Excel (.xlsx) ou CSV e tente de novo.", true);
    }
    ev.target.value = "";
  });
  $("#lote-classificar").addEventListener("click", () => {
    const t = $("#lote-texto").value;
    if (!t.trim()) { msgLote("Cole as linhas da planilha ou envie o arquivo.", true); return; }
    classificar(lerTextoTabela(t));
  });
  $("#lote-excel").addEventListener("click", () => {
    if (!lote || !lote.itens.length) return;
    baixarArquivo(montarXlsx([abaLoteNcm(lote.itens)]), `ncm-reducao-${hojeIso()}.xlsx`,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  });

  telas.ncm = {
    aoMostrar() { carregar(); },
    texto() {
      if (!resultados.length) return "";
      return `Consulta: ${inBusca.value.trim()}\n\n` + resultados.slice(0, 5).map(textoResultado).join("\n\n") + "\n\n" + AVISO_TEXTO;
    },
    impressao() {
      return `<h1>NCM com redução — anexos da LC 214/2025</h1>
        <p><strong>Consulta:</strong> ${esc(inBusca.value.trim()) || "—"}</p>
        ${resultados.map((r) => `<div class="cartao-impressao">${esc(textoResultado(r)).split("\n").map((l) => `<p>${l}</p>`).join("")}</div>`).join("") || "<p>Nenhum item encontrado nos anexos.</p>"}
        ${rodapeImpressao()}`;
    }
  };
})();

/* =================================================================== */
/* Simples Nacional: IBS/CBS por fora? (simulador)                      */
/* =================================================================== */

(function telaSimples() {
  const campos = { faturamento: "#sim-fat", percEmpresas: "#sim-emp", compras: "#sim-compras", aliqDas: "#sim-das", parteIbsCbs: "#sim-parte", aliqIbsCbs: "#sim-aliq" };
  const padraoAliq = Math.round((CONFIG.cbs + CONFIG.ibs) * 10000) / 100;
  $("#sim-aliq").value = formatarNumero(padraoAliq);
  $("#sim-aliq-ajuda").textContent = `Padrão: ${formatarNumero(padraoAliq)}% (CBS ${formatarNumero(CONFIG.cbs * 100)}% + IBS ${formatarNumero(CONFIG.ibs * 100)}% de 2027). Para simular outro ano, troque o número.`;
  let reducao = 0;
  let r = null;
  let entrada = null;

  const pct = (v) => `${formatarNumero(v)}%`;
  const linha = (rotulo, a, b, forte = false) => `<tr${forte ? ' class="linha-forte"' : ""}><th scope="row">${rotulo}</th><td>${a}</td><td>${b}</td></tr>`;

  function calcular() {
    entrada = { reducao };
    for (const [k, sel] of Object.entries(campos)) entrada[k] = parseValor($(sel).value);
    const invalido = Object.entries(campos).find(([k]) => !Number.isFinite(entrada[k]));
    const box = $("#sim-resultado");
    const msg = $("#sim-mensagem");
    if (invalido || !(entrada.faturamento > 0)) {
      r = null; box.innerHTML = ""; $('[data-acoes="simples"]').hidden = true;
      msg.hidden = false; msg.textContent = "Preencha os números (ex.: 50.000,00).";
      return;
    }
    r = simularOpcaoSimples(entrada);
    const s = r.simples, g = r.regular, m = formatarMoeda;
    msg.hidden = false;
    msg.textContent = r.recomendacao === "regular"
      ? `Optar pelo IBS/CBS por fora tende a compensar: cerca de ${m(r.diferenca)} a mais por mês para o cliente.`
      : r.recomendacao === "simples"
        ? `Ficar com tudo no DAS tende a compensar: optar custaria cerca de ${m(-r.diferenca)} por mês.`
        : "Praticamente empate: decida pelo que os clientes dele preferem e pela burocracia.";
    box.innerHTML = `<table class="tabela-simulacao">
      <thead><tr><th></th><th scope="col">Tudo no DAS</th><th scope="col">IBS/CBS por fora</th></tr></thead>
      <tbody>
        ${linha("DAS", m(s.das), m(g.das))}
        ${linha("IBS/CBS a pagar", "dentro do DAS", m(g.ibsCbs))}
        ${linha("Créditos das compras", "não tem", m(g.creditosCompras))}
        ${linha("Crédito que os clientes empresa recebem", m(s.creditoClientes), m(g.creditoClientes))}
        ${linha("Resultado do mês", m(s.liquido), m(g.liquido), true)}
      </tbody></table>
      ${g.saldoCredor ? `<p class="ajuda">Sobra crédito de ${m(g.saldoCredor)} no mês (pode ser usado depois ou pedido de volta, conforme a lei).</p>` : ""}
      <ul class="pendencias">
        <li>Alíquota usada: ${pct(r.aliqEfetiva)}${reducao ? ` (com redução de ${reducao === 100 ? "100%" : reducao + "%"})` : ""}.</li>
        <li>A opção vale por semestre (janeiro ou julho), é feita em <strong>setembro ou março</strong> e não pode ser desfeita no semestre (LC 123, art. 13, § 10).</li>
        <li>Por fora, o cliente passa a apurar IBS/CBS todo mês: conte o custo dessa rotina.</li>
      </ul>`;
    $('[data-acoes="simples"]').hidden = false;
  }

  Object.values(campos).forEach((sel) => $(sel).addEventListener("input", calcular));
  $("#sim-reducao").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-sim-red]");
    if (!b) return;
    reducao = Number(b.dataset.simRed);
    $$("[data-sim-red]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    calcular();
  });
  calcular();

  function texto() {
    if (!r) return "";
    const m = formatarMoeda, s = r.simples, g = r.regular;
    return [
      "Simples Nacional: tudo no DAS ou IBS/CBS por fora? (estimativa mensal)",
      `Faturamento ${m(entrada.faturamento)} · ${formatarNumero(entrada.percEmpresas)}% para empresas · compras com crédito ${m(entrada.compras)} · DAS ${formatarNumero(entrada.aliqDas)}% · IBS+CBS ${formatarNumero(r.aliqEfetiva)}%`,
      "",
      `Tudo no DAS: DAS ${m(s.das)} · crédito aos clientes empresa ${m(s.creditoClientes)} · resultado ${m(s.liquido)}`,
      `IBS/CBS por fora: DAS ${m(g.das)} + IBS/CBS ${m(g.ibsCbs)} (créditos ${m(g.creditosCompras)}) · crédito aos clientes empresa ${m(g.creditoClientes)} · resultado ${m(g.liquido)}`,
      `Diferença: ${m(r.diferenca)} por mês (${r.recomendacao === "regular" ? "a favor de optar" : r.recomendacao === "simples" ? "a favor de ficar no DAS" : "empate"}).`,
      "Opção semestral, feita em setembro ou março (LC 123, art. 13, §§ 9º e 10; LC 214/2025, art. 41, § 3º).",
      "",
      AVISO_TEXTO,
    ].join("\n");
  }
  telas.simples = {
    aoMostrar() { calcular(); },
    texto,
    impressao() { return `<h1>Simples Nacional: IBS/CBS por fora?</h1>${esc(texto()).split("\n").map((l) => `<p>${l}</p>`).join("")}${rodapeImpressao()}`; },
  };
})();

/* =================================================================== */
/* Conferir nota fiscal (XML de NF-e/NFC-e)                             */
/* =================================================================== */

(function telaXml() {
  const caixa = $("#xml-resultado");
  const acoes = $('[data-acoes="xml"]');
  let base = null;
  let conferencias = [];

  function mensagem(t, erro = false) {
    const m = $("#xml-mensagem");
    m.textContent = t; m.hidden = !t; m.classList.toggle("erro", erro);
  }

  function carregarBase() {
    if (base) return Promise.resolve(base);
    return Promise.all([
      fetch("data/cclasstrib.json").then((r) => { if (!r.ok) throw new Error(); return r.json(); }),
      fetch("data/anexos-lc214.json").then((r) => (r.ok ? r.json() : { anexos: [] })).catch(() => ({ anexos: [] })),
    ]).then(([t, a]) => {
      base = { tabela: Array.isArray(t) ? t : (t.itens || []), anexos: a.anexos || [], cbs2027: Math.round(CONFIG.cbs * 10000) / 100 };
      return base;
    });
  }

  const ncmBr = (c) => (/^\d{8}$/.test(c) ? `${c.slice(0, 4)}.${c.slice(4, 6)}.${c.slice(6)}` : c);
  const tituloNota = (n) => `${n.modelo === "65" ? "NFC-e" : "NF-e"} ${n.numero}${n.serie ? "/" + n.serie : ""}`;

  function desenhar(falhas) {
    caixa.innerHTML = conferencias.map((c) => {
      const n = c.nota;
      const comAlerta = c.itens.filter((i) => i.alertas.length);
      const selo = c.erros ? `${c.erros} ${c.erros === 1 ? "erro" : "erros"}${c.avisos ? ` · ${c.avisos} para conferir` : ""}`
        : c.avisos ? `${c.avisos} para conferir` : "Tudo certo";
      return `<article class="cartao cartao-xml">
        <p class="selo-reducao">${esc(selo)}</p>
        <p class="cartao-codigo">${esc(tituloNota(n))} <small>${esc(dataBr(n.emissao))}</small></p>
        <p class="contexto-lei">${esc(n.emitente.nome)}${n.valorTotal !== null ? ` — ${esc(formatarMoeda(n.valorTotal))}` : ""} — ${n.itens.length} ${n.itens.length === 1 ? "item" : "itens"}</p>
        ${comAlerta.map((i) => `<div class="item-xml">
          <p><strong>Item ${i.n}</strong> — ${esc(i.descricao)} <small>NCM ${esc(ncmBr(i.ncm) || "—")}${i.ibscbs && i.ibscbs.cclasstrib ? ` · cClassTrib ${esc(i.ibscbs.cclasstrib)}` : ""}</small></p>
          <ul>${i.alertas.map((a) => `<li class="alerta-${a.nivel}"><span aria-hidden="true">${a.nivel === "erro" ? "✗" : "!"}</span> <span class="sr-only">${a.nivel === "erro" ? "Erro:" : "Conferir:"}</span>${esc(a.texto)}</li>`).join("")}</ul>
        </div>`).join("")}
        ${comAlerta.length < c.itens.length ? `<p class="ajuda">✓ ${c.itens.length - comAlerta.length} ${c.itens.length - comAlerta.length === 1 ? "item sem apontamento" : "itens sem apontamentos"}.</p>` : ""}
      </article>`;
    }).join("");
    acoes.hidden = conferencias.length === 0;
    const erros = conferencias.reduce((s, c) => s + c.erros, 0);
    const avisos = conferencias.reduce((s, c) => s + c.avisos, 0);
    let t = conferencias.length
      ? `${conferencias.length} ${conferencias.length === 1 ? "nota conferida" : "notas conferidas"}: ${erros} ${erros === 1 ? "erro" : "erros"} e ${avisos} ${avisos === 1 ? "ponto" : "pontos"} para conferir.`
      : "";
    if (falhas.length) t += `${t ? " " : ""}Não li: ${falhas.join(", ")}.`;
    mensagem(t, !conferencias.length && falhas.length > 0);
  }

  $("#xml-arquivos").addEventListener("change", async (ev) => {
    const arquivos = Array.from(ev.target.files || []);
    if (!arquivos.length) return;
    mensagem("Conferindo…");
    try { await carregarBase(); } catch {
      mensagem("Não foi possível carregar a tabela oficial. Abra o app com internet uma vez para guardar no aparelho.", true);
      return;
    }
    conferencias = [];
    const falhas = [];
    for (const arq of arquivos.slice(0, 200)) {
      try {
        const nota = lerNfe(await arq.text());
        if (!nota.ok) { falhas.push(arq.name); continue; }
        conferencias.push(conferirNfe(nota, base));
      } catch { falhas.push(arq.name); }
    }
    conferencias.sort((a, b) => b.erros - a.erros || b.avisos - a.avisos);
    desenhar(falhas);
    ev.target.value = "";
  });

  $("#xml-excel").addEventListener("click", () => {
    if (!conferencias.length) return;
    baixarArquivo(montarXlsx([abaConferencia(conferencias)]), `conferencia-nfe-${hojeIso()}.xlsx`,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  });

  function textoNota(c) {
    const linhas = [`${tituloNota(c.nota)} — ${dataBr(c.nota.emissao)} — ${c.nota.emitente.nome}`];
    for (const i of c.itens) for (const a of i.alertas) linhas.push(`${a.nivel === "erro" ? "✗" : "!"} Item ${i.n} (${i.descricao}): ${a.texto}`);
    if (!c.erros && !c.avisos) linhas.push("✓ Tudo certo.");
    return linhas.join("\n");
  }

  async function mostrarNotas() {
    const d = await buscarJson("data/notas-tecnicas.json");
    const itens = d && Array.isArray(d.itens) ? d.itens : [];
    $("#xml-notas").hidden = !itens.length;
    if (!itens.length) return;
    const novas = itens.filter((n) => n.vistaEm && diasDesde(n.vistaEm) <= 30).length;
    $("#xml-notas-novas").hidden = !novas;
    $("#xml-notas-novas").textContent = `${novas} ${novas === 1 ? "nova" : "novas"}`;
    $("#xml-notas-lista").innerHTML = itens.slice(0, 8).map((n) => `<li><a href="${esc(n.link)}" target="_blank" rel="noopener">${n.vistaEm && diasDesde(n.vistaEm) <= 30 ? '<span class="selo-novo">Nova</span>' : ""}${esc(n.titulo)}</a>${n.data ? `<span class="meta">${esc(dataBr(n.data))}</span>` : ""}</li>`).join("");
    $("#xml-notas-info").innerHTML = `Lista do <a href="${esc(d.url)}" target="_blank" rel="noopener">Portal da NF-e</a>, conferida pelo robô em ${esc(dataBr(d.conferidoEm))}. Nota nova também aparece nas Novidades da tela inicial.`;
  }

  telas.xml = {
    aoMostrar() { carregarBase().catch(() => {}); mostrarNotas(); },
    texto() {
      if (!conferencias.length) return "";
      return "Conferência de IBS/CBS nas notas fiscais\n\n" + conferencias.map(textoNota).join("\n\n") + "\n\n" + AVISO_TEXTO;
    },
    impressao() {
      return `<h1>Conferência de IBS/CBS nas notas fiscais</h1>
        ${conferencias.map((c) => `<div class="cartao-impressao">${esc(textoNota(c)).split("\n").map((l, k) => (k ? `<p>${l}</p>` : `<p><strong>${l}</strong></p>`)).join("")}</div>`).join("")}
        ${rodapeImpressao()}`;
    }
  };
})();

/* =================================================================== */
/* Diagnóstico rápido do cliente (regras fixas + artigo da lei)         */
/* =================================================================== */

(function telaDiagnostico() {
  const resp = { regime: null, atividade: null, vende: null, estoque: null, receitaAbaixo: true };
  const opcoes = { ...OPCOES_DIAGNOSTICO, estoque: [[true, "Sim"], [false, "Não"]], receitaAbaixo: [[true, "Sim"], [false, "Não"]] };
  const caixa = $("#diag-resultado");
  const acoes = $('[data-acoes="diagnostico"]');
  let pontos = [];

  $$("[data-diag]").forEach((grupo) => {
    const campo = grupo.dataset.diag;
    grupo.innerHTML = opcoes[campo].map(([v, rotulo], i) =>
      `<button type="button" class="chip" data-valor="${i}" aria-pressed="${String(resp[campo] === v)}">${esc(rotulo)}</button>`).join("");
    grupo.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-valor]");
      if (!b) return;
      resp[campo] = opcoes[campo][Number(b.dataset.valor)][0];
      $$("[data-valor]", grupo).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      montar();
    });
  });

  function cliente() { return $("#diag-cliente").value.trim(); }

  function marcarChips() {
    $$("[data-diag]").forEach((grupo) => {
      const campo = grupo.dataset.diag;
      $$("[data-valor]", grupo).forEach((b) => b.setAttribute("aria-pressed", String(opcoes[campo][Number(b.dataset.valor)][0] === resp[campo])));
    });
  }
  function salvarNaCarteira() {
    const nome = cliente();
    const completo = ["regime", "atividade", "vende", "estoque"].every((c) => resp[c] !== null);
    $("#diag-salvo").hidden = !(nome && completo);
    if (!nome || !completo) return;
    const cart = lerCarteira(armazenamento.ler(CHAVE_CARTEIRA));
    cart.clientes[nome] = { ...(cart.clientes[nome] || {}), ...resp, atualizadoEm: hojeIso() };
    armazenamento.gravar(CHAVE_CARTEIRA, cart);
    $("#diag-salvo").innerHTML = `Guardado na <a href="#clientes">carteira de clientes</a>.`;
  }

  function montar() {
    $("#diag-campo-receita").hidden = resp.regime !== "rural";
    const faltam = ["regime", "atividade", "vende", "estoque"].filter((c) => resp[c] === null).length;
    if (faltam) {
      pontos = [];
      caixa.innerHTML = "";
      acoes.hidden = true;
      $("#diag-mensagem").textContent = `Falta${faltam > 1 ? "m" : ""} ${faltam} pergunta${faltam > 1 ? "s" : ""}.`;
      return;
    }
    pontos = diagnosticarCliente(resp, CONFIG);
    salvarNaCarteira();
    $("#diag-mensagem").textContent = `${pontos.length} pontos para ${cliente() || "este cliente"}:`;
    caixa.innerHTML = pontos.map((p, i) => `<article class="cartao cartao-diag">
      <p class="cartao-codigo"><span class="num-diag">${i + 1}</span> ${esc(p.titulo)}</p>
      <p>${esc(p.texto)}</p>
      <div class="linha-botoes">
        ${p.artigos.map((a) => `<button type="button" class="botao botao-artigo" data-diag-art="${a}">Art. ${a}</button>`).join("")}
        ${p.ferramenta ? `<a class="botao" href="${p.ferramenta.hash}">${esc(p.ferramenta.rotulo)} →</a>` : ""}
      </div>
    </article>`).join("");
    acoes.hidden = false;
  }

  $("#diag-cliente").addEventListener("change", () => { if (pontos.length) salvarNaCarteira(); });
  $("#diag-cliente").addEventListener("input", () => { if (pontos.length) $("#diag-mensagem").textContent = `${pontos.length} pontos para ${cliente() || "este cliente"}:`; });
  caixa.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-diag-art]");
    if (!b) return;
    leiPendente = b.dataset.diagArt;
    location.hash = "#lei";
  });
  montar();

  telas.diagnostico = {
    aoMostrar() {
      if (!clientePendente) return;
      const nome = clientePendente;
      clientePendente = null;
      const salvo = lerCarteira(armazenamento.ler(CHAVE_CARTEIRA)).clientes[nome] || {};
      $("#diag-cliente").value = nome;
      for (const c of ["regime", "atividade", "vende", "estoque"]) resp[c] = salvo[c] === undefined ? null : salvo[c];
      resp.receitaAbaixo = salvo.receitaAbaixo === false ? false : true;
      marcarChips();
      montar();
    },
    texto() { return pontos.length ? textoDiagnostico(cliente(), pontos) + "\n\n" + AVISO_TEXTO : ""; },
    impressao() {
      return `<h1>Diagnóstico da Reforma Tributária</h1>
        <p><strong>Cliente:</strong> ${esc(cliente()) || "—"}</p>
        ${pontos.map((p, i) => `<div class="cartao-impressao"><p><strong>${i + 1}. ${esc(p.titulo)}</strong></p><p>${esc(p.texto)}</p>${p.artigos.length ? `<p><em>Base: LC 214/2025, art. ${p.artigos.join(", ")}.</em></p>` : ""}</div>`).join("")}
        ${rodapeImpressao()}`;
    }
  };
})();

/* =================================================================== */
/* Consultar a lei (LC 214/2025, texto oficial guardado no aparelho)    */
/* =================================================================== */

(function telaLei() {
  const inBusca = $("#lei-busca");
  const caixa = $("#lei-resultados");
  const acoes = $('[data-acoes="lei"]');
  let lei = null;
  let carregando = null;
  let resultados = [];

  function mensagem(t) {
    $("#lei-mensagem").textContent = t;
    $("#lei-mensagem").hidden = !t;
  }

  function carregar() {
    if (lei || carregando) return carregando;
    carregando = fetch("data/lc214.json")
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((d) => {
        lei = d;
        lei.artigos.forEach((a) => { a._busca = normalizarTexto(a.texto + " " + (a.contexto || "")); });
        $("#lei-fonte").innerHTML = `Texto oficial do <a href="${esc(d.url)}" target="_blank" rel="noopener">Planalto</a>, versão de ${esc(dataBr(d.baixadoEm))} · ${d.artigos.length} artigos em vigor (texto revogado fica de fora). O robô confere todo dia.`;
        buscar();
      })
      .catch(() => {
        carregando = null;
        mensagem("Não foi possível carregar a lei. Abra o app com internet uma vez para guardar o texto no aparelho.");
      });
    return carregando;
  }

  const ACENTOS = { a: "[aáàâã]", e: "[eéê]", i: "[ií]", o: "[oóôõ]", u: "[uúü]", c: "[cç]" };
  function destacar(textoEsc, termo) {
    const palavras = termosDaLei(termo).filter((p) => !/^\d+$/.test(p));
    if (!palavras.length) return textoEsc;
    const re = new RegExp("[\\p{L}\\p{N}]*(?:" + palavras.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[aeiouc]/g, (l) => ACENTOS[l])).join("|") + ")[\\p{L}\\p{N}]*", "giu");
    return textoEsc.replace(re, "<mark>$&</mark>");
  }

  function linkOficial(a) { return `${lei.url}#art${a.n}`; }
  function textoArtigo(a) { return `LC 214/2025 — ${a.rotulo}\n${a.texto}\nFonte: ${linkOficial(a)}`; }

  function cartao(a, i, termo) {
    return `<article class="cartao cartao-lei">
      <p class="cartao-codigo">${esc(a.rotulo)}</p>
      ${a.contexto ? `<p class="contexto-lei">${esc(a.contexto)}</p>` : ""}
      <p class="trecho-lei">${destacar(esc(trechoDaLei(a.texto, termo)), termo)}</p>
      <details class="artigo-inteiro"><summary>Ver artigo inteiro</summary>
        <div class="texto-lei">${destacar(esc(a.texto), termo).split("\n").map((l) => `<p>${l}</p>`).join("")}</div>
      </details>
      <div class="linha-botoes">
        <button type="button" class="botao" data-lei-copiar="${i}">Copiar artigo</button>
        <a class="botao" href="${esc(linkOficial(a))}" target="_blank" rel="noopener">Site oficial</a>
      </div>
    </article>`;
  }

  function buscar() {
    if (!lei) return;
    const termo = inBusca.value.trim();
    resultados = termo ? buscarNaLei(lei.artigos, termo, 30) : [];
    caixa.innerHTML = resultados.map((a, i) => cartao(a, i, termo)).join("");
    if (resultados.length === 1) $("details.artigo-inteiro", caixa).open = true;
    acoes.hidden = resultados.length === 0;
    if (!termo) mensagem("");
    else if (!resultados.length) mensagem("Nada encontrado. Tente menos palavras ou o número do artigo.");
    else mensagem(resultados.length === 30 ? "Mostrando os 30 artigos mais relevantes. Acrescente palavras para refinar." : `${resultados.length} ${resultados.length === 1 ? "artigo" : "artigos"}.`);
  }

  let espera = null;
  inBusca.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(buscar, 200); });
  $("#lei-exemplos").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-lei-exemplo]");
    if (!b) return;
    inBusca.value = b.dataset.leiExemplo;
    buscar();
  });
  caixa.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-lei-copiar]");
    if (b) copiarComFeedback(b, textoArtigo(resultados[Number(b.dataset.leiCopiar)]));
  });

  // ---- O que mudou no texto (data/lei-mudancas.json, gravado pelo robô) ----
  const nomeTipo = { alterado: "alterado", incluido: "incluído", removido: "revogado ou renumerado", anexos: "listas de NCM/NBS" };
  // Quando um parágrafo virou outro, marca só as palavras do meio que mudaram.
  function marcarMeio(a, b) {
    const pa = a.split(/(\s+)/), pb = b.split(/(\s+)/);
    let i = 0;
    while (i < pa.length && i < pb.length && pa[i] === pb[i]) i++;
    let j = 0;
    while (j < pa.length - i && j < pb.length - i && pa[pa.length - 1 - j] === pb[pb.length - 1 - j]) j++;
    const parte = (arr) => esc(arr.slice(0, i).join("")) + (arr.length - j > i ? `<mark>${esc(arr.slice(i, arr.length - j).join(""))}</mark>` : "") + esc(arr.slice(arr.length - j).join(""));
    return [parte(pa), parte(pb)];
  }
  function trechosMudanca(m) {
    const saiu = (m.saiu || []).slice(0, 6), entrou = (m.entrou || []).slice(0, 6);
    const s = saiu.map((l) => esc(l)), e = entrou.map((l) => esc(l));
    for (let k = 0; k < Math.min(saiu.length, entrou.length); k++) [s[k], e[k]] = marcarMeio(saiu[k], entrou[k]);
    return s.map((h) => `<p class="trecho-saiu">${h}</p>`).join("") + e.map((h) => `<p class="trecho-entrou">${h}</p>`).join("");
  }

  async function mostrarMudancas() {
    const d = await buscarJson("data/lei-mudancas.json");
    const itens = d && Array.isArray(d.itens) ? d.itens : [];
    $("#lei-mudancas-info").textContent = itens.length
      ? `O robô confere o texto oficial todo dia${d.vigiadoDesde ? ` desde ${dataBr(d.vigiadoDesde)}` : ""}. Mudanças mais recentes primeiro:`
      : `Nenhuma mudança no texto oficial desde ${d && d.vigiadoDesde ? dataBr(d.vigiadoDesde) : "o início da vigilância"}. O robô confere todo dia e avisa aqui e na tela inicial.`;
    const recentes = itens.filter((m) => m.data && diasDesde(m.data) <= 30).length;
    $("#lei-mudancas-contador").hidden = !recentes;
    $("#lei-mudancas-contador").textContent = `${recentes} ${recentes === 1 ? "recente" : "recentes"}`;
    $("#lei-mudancas-lista").innerHTML = itens.slice(0, 40).map((m) => `<article class="mudanca-lei">
      <p class="cartao-codigo">${m.n === "Anexos" ? "Anexos" : `Art. ${esc(m.n)}`} <small>${esc(nomeTipo[m.tipo] || m.tipo)} · ${esc(dataBr(m.data))}</small></p>
      ${m.contexto ? `<p class="contexto-lei">${esc(m.contexto)}</p>` : ""}
      ${trechosMudanca(m)}
      ${(m.saiu || []).length > 6 || (m.entrou || []).length > 6 ? '<p class="ajuda">Há mais trechos: veja o artigo inteiro.</p>' : ""}
      ${m.tipo === "alterado" || m.tipo === "incluido" ? `<button type="button" class="botao" data-lei-mud="${esc(m.n)}">Ver o artigo como está hoje</button>` : ""}
    </article>`).join("");
  }
  $("#lei-mudancas-lista").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-lei-mud]");
    if (!b) return;
    inBusca.value = b.dataset.leiMud;
    if (lei) buscar(); else carregar();
    inBusca.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  telas.lei = {
    aoMostrar() {
      mostrarMudancas();
      if (leiAbrirMudancas) { $("#lei-mudancas").open = true; leiAbrirMudancas = false; }
      if (leiPendente) { inBusca.value = leiPendente; leiPendente = null; }
      if (lei) buscar(); else carregar();
    },
    texto() {
      if (!resultados.length) return "";
      return resultados.slice(0, 5).map(textoArtigo).join("\n\n") + (resultados.length > 5 ? `\n\n(+${resultados.length - 5} artigos — veja no app)` : "");
    },
    impressao() {
      const termo = inBusca.value.trim();
      return `<h1>LC 214/2025 — consulta</h1>
        <p><strong>Busca:</strong> ${esc(termo) || "—"} · ${resultados.length} ${resultados.length === 1 ? "artigo" : "artigos"}</p>
        ${resultados.map((a) => `<div class="cartao-impressao"><p><strong>${esc(a.rotulo)}</strong>${a.contexto ? ` — <em>${esc(a.contexto)}</em>` : ""}</p>${esc(a.texto).split("\n").map((l) => `<p>${l}</p>`).join("")}</div>`).join("")}
        <p class="rodape-impressao">Fonte: ${esc(lei ? lei.url : "")} (texto conferido em ${esc(lei ? dataBr(lei.baixadoEm) : "")}). Gerado em ${esc(dataHoraAgora())}.</p>`;
    }
  };
})();

/* =================================================================== */
/* Proposta de honorários                                               */
/* =================================================================== */

(function telaProposta() {
  const CHAVE = "reformaFacil.proposta.v1";
  const salvo = armazenamento.ler(CHAVE) || {};
  const campos = ["escritorio", "contato", "cliente", "extra", "valor", "condicoes", "validade"];
  const el = Object.fromEntries(campos.map((c) => [c, $("#prop-" + c)]));
  let tipo = salvo.tipo === "mensal" ? "mensal" : "unico";
  let marcados = Array.isArray(salvo.marcados) ? salvo.marcados : SERVICOS_PROPOSTA.map((_, i) => i < 4);
  let ultimo = null;

  if (!salvo.escritorio && ESCRITORIO.nome) salvo.escritorio = ESCRITORIO.nome;
  for (const c of campos) if (typeof salvo[c] === "string") el[c].value = salvo[c];

  $("#prop-servicos").innerHTML = SERVICOS_PROPOSTA.map((s, i) =>
    `<label class="campo-check"><input type="checkbox" data-servico="${i}"${marcados[i] ? " checked" : ""}> ${esc(s)}</label>`).join("");

  const botoesTipo = $$("[data-prop-tipo]");
  function marcarTipo() { botoesTipo.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.propTipo === tipo))); }
  marcarTipo();

  function salvar() {
    const dados = { tipo, marcados };
    for (const c of campos) dados[c] = el[c].value;
    armazenamento.gravar(CHAVE, dados);
  }

  function atualizar() {
    const servicos = SERVICOS_PROPOSTA.filter((_, i) => marcados[i]);
    if (el.extra.value.trim()) servicos.push(el.extra.value.trim());
    const valorTxt = el.valor.value.trim();
    const r = montarProposta({
      escritorio: el.escritorio.value, contato: el.contato.value, cliente: el.cliente.value,
      servicos, valor: valorTxt ? parseValor(valorTxt) : NaN, tipo, condicoes: el.condicoes.value,
      hojeIso: hojeIso(), validadeDias: parseValor(el.validade.value || "15"),
    });
    const msg = $("#prop-mensagem");
    if (!r.ok) {
      ultimo = null;
      msg.textContent = r.erro;
      msg.hidden = false;
      $("#prop-previa").hidden = true;
    } else {
      ultimo = r;
      msg.hidden = true;
      $("#prop-previa").textContent = r.linhas.join("\n");
      $("#prop-previa").hidden = false;
    }
    salvar();
  }

  $("#tela-proposta").addEventListener("input", atualizar);
  $("#prop-servicos").addEventListener("change", (ev) => {
    marcados[Number(ev.target.dataset.servico)] = ev.target.checked;
    atualizar();
  });
  botoesTipo.forEach((b) => b.addEventListener("click", () => { tipo = b.dataset.propTipo; marcarTipo(); atualizar(); }));

  telas.proposta = {
    aoMostrar() { atualizar(); },
    texto() { return ultimo ? ultimo.linhas.join("\n") : ""; },
    impressao() {
      if (!ultimo) return "<h1>Proposta de serviços</h1><p>Preencha cliente, serviços e valor.</p>";
      const [titulo, , ...resto] = ultimo.linhas;
      let corpo = "";
      let itens = [];
      const fecharLista = () => { if (itens.length) { corpo += `<ul>${itens.join("")}</ul>`; itens = []; } };
      for (const l of resto) {
        if (l.startsWith("• ")) { itens.push(`<li>${esc(l.slice(2))}</li>`); continue; }
        fecharLista();
        corpo += l ? `<p>${esc(l)}</p>` : '<div class="espaco-proposta"></div>';
      }
      fecharLista();
      return `<h1>${esc(titulo)}</h1>${corpo}
        <p class="assinatura-proposta">______________________________<br>${esc(el.escritorio.value.trim() || "Responsável")}</p>
        <p class="rodape-impressao">Gerada em ${esc(dataHoraAgora())}.</p>`;
    }
  };
})();

/* =================================================================== */
/* Início                                                               */
/* =================================================================== */

if (ESCRITORIO.nome) {
  const el = $("#inicio-escritorio");
  el.textContent = `por ${ESCRITORIO.nome}`;
  el.hidden = false;
}
if (COBRANCA_ATIVA) $("#inicio-plano").hidden = false;

if (zapCompleto) {
  const a = $("#inicio-contato");
  a.href = "https://wa.me/" + zapCompleto;
  a.textContent = ESCRITORIO.nome ? `Falar com ${ESCRITORIO.nome}` : "Falar com o escritório no WhatsApp";
  a.hidden = false;
}

/* ---------- Tela inicial: prazos, novidades e links ---------- */

function dataBr(iso) {
  const [a, m, d] = String(iso).split("-");
  return d && m && a ? `${d}/${m}/${a}` : "";
}

function diasAte(iso, hoje = new Date()) {
  const [a, m, d] = iso.split("-").map(Number);
  const alvo = new Date(a, m - 1, d);
  const base = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return Math.round((alvo - base) / 864e5);
}

function mostrarPrazos() {
  const proximos = (CONFIG.prazos || [])
    .map((p) => ({ ...p, dias: diasAte(p.data) }))
    .filter((p) => p.dias >= 0)
    .sort((a, b) => a.dias - b.dias)
    .slice(0, 3);
  $("#bloco-prazos").hidden = proximos.length === 0;
  $("#inicio-prazos").innerHTML = proximos.map((p) => {
    const falta = p.dias === 0 ? "hoje" : p.dias === 1 ? "amanhã" : `faltam ${p.dias.toLocaleString("pt-BR")} dias`;
    return `<li><span class="quando">${esc(dataBr(p.data))}<small>${esc(falta)}</small></span><span>${esc(p.texto)}</span></li>`;
  }).join("");
}

function novidadeHtml(n) {
  return `<li>
    <a href="${esc(n.link)}" target="_blank" rel="noopener">${n.novo ? '<span class="selo-novo">Novo</span>' : ""}${n.importante ? '<span class="selo-atencao">Atenção</span>' : ""}${esc(n.titulo)}</a>
    <span class="meta">${esc(dataBr(n.data))} · ${esc(n.fonte)} · <a class="enviar-novidade" href="https://wa.me/?text=${encodeURIComponent(n.titulo + "\n" + n.link)}" target="_blank" rel="noopener">Enviar no WhatsApp</a></span>
  </li>`;
}

const CHAVE_NOVIDADES = "reformaFacil.novidadesVistas.v1";

function diasDesde(iso) {
  const [a, m, d] = String(iso).split("-").map(Number);
  const [ha, hm, hd] = hojeIso().split("-").map(Number);
  return Math.round((Date.UTC(ha, hm - 1, hd) - Date.UTC(a, m - 1, d)) / 864e5);
}

async function mostrarMudancaLei() {
  const d = await buscarJson("data/lei-mudancas.json");
  const recentes = (d && Array.isArray(d.itens) ? d.itens : []).filter((m) => m.data && diasDesde(m.data) <= 30);
  const faixa = $("#inicio-lei-mudou");
  if (!recentes.length) { faixa.hidden = true; return; }
  const arts = [...new Set(recentes.map((m) => (m.n === "Anexos" ? "anexos" : `art. ${m.n}`)))];
  faixa.innerHTML = `A LC 214/2025 mudou em ${esc(dataBr(recentes[0].data))}: ${esc(arts.slice(0, 5).join(", "))}${arts.length > 5 ? ` e mais ${arts.length - 5}` : ""}. <a href="#lei" id="inicio-lei-mudou-link">Ver o que mudou →</a>`;
  faixa.hidden = false;
  $("#inicio-lei-mudou-link").addEventListener("click", () => { leiAbrirMudancas = true; });
}

// Notas técnicas da NF-e que apareceram nos últimos 30 dias viram novidade.
async function notasTecnicasRecentes() {
  const d = await buscarJson("data/notas-tecnicas.json");
  return (d && Array.isArray(d.itens) ? d.itens : [])
    .filter((n) => n.vistaEm && diasDesde(n.vistaEm) <= 30)
    .map((n) => ({ titulo: `Nova nota técnica da NF-e: ${n.titulo}`, link: n.link, data: n.vistaEm, fonte: "Portal da NF-e", importante: true }));
}

async function mostrarNovidades() {
  try {
    const r = await fetch("data/novidades.json");
    if (r.ok) {
      const notas = await notasTecnicasRecentes();
      const validos = [...notas, ...((await r.json()).itens || [])]
        .filter((n) => /^https:\/\//.test(n.link))
        .sort((a, b) => String(b.data).localeCompare(String(a.data)));
      const marcado = marcarNovidades(validos, armazenamento.ler(CHAVE_NOVIDADES));
      const itens = marcado.itens;
      if (marcado.vistoAte) armazenamento.gravar(CHAVE_NOVIDADES, marcado.vistoAte);
      const contador = $("#novidades-contador");
      contador.hidden = marcado.novos === 0;
      contador.textContent = marcado.novos === 1 ? "1 nova" : `${marcado.novos} novas`;
      if (itens.length) {
        $("#inicio-novidades").innerHTML = itens.slice(0, 5).map(novidadeHtml).join("");
        $("#inicio-novidades-mais").innerHTML = itens.slice(5).map(novidadeHtml).join("");
        $("#inicio-mais").hidden = itens.length <= 5;
        $("#bloco-novidades").hidden = false;
        const resumo = resumoNovidades(validos, hojeIso(), 7);
        if (resumo.qtd) {
          $("#resumo-semana-info").textContent = `Resumo da semana pronto para mandar aos clientes (${resumo.qtd} ${resumo.qtd === 1 ? "notícia oficial" : "notícias oficiais"}${resumo.qtd > 8 ? "; vão as 8 mais recentes" : ""}).`;
          $("#resumo-whatsapp").href = "https://wa.me/?text=" + encodeURIComponent(resumo.texto);
          $("#resumo-copiar").onclick = (e) => copiarComFeedback(e.currentTarget, resumo.texto);
          $("#resumo-semana").hidden = false;
        }
      }
    }
  } catch { /* sem internet e sem cópia guardada: o bloco fica escondido */ }
  try {
    const r = await fetch("data/status.json");
    if (r.ok) {
      const st = await r.json();
      if (st.conferidoEm) $("#inicio-conferido").textContent = `Dados oficiais conferidos automaticamente em ${dataBr(st.conferidoEm)}.`;
    }
  } catch { /* opcional */ }
}

function mostrarLinks() {
  $("#inicio-links").innerHTML = (CONFIG.links || [])
    .filter((l) => /^https:\/\//.test(l.url))
    .map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.nome)}</a></li>`)
    .join("");
}

async function buscarJson(caminho) {
  try {
    const r = await fetch(caminho, { cache: "no-store" });
    if (r.ok) return await r.json();
  } catch { /* sem internet: o service worker devolve a cópia guardada, se houver */ }
  return null;
}

function baixarArquivo(bytes, nome, tipo) {
  const url = URL.createObjectURL(new Blob([bytes], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

$("#inicio-planilha").addEventListener("click", async () => {
  if (!temPlano()) {
    irParaPlano("A planilha completa da reforma faz parte do Plano Profissional.");
    return;
  }
  const botao = $("#inicio-planilha");
  const aviso = $("#planilha-msg");
  botao.disabled = true;
  aviso.hidden = false;
  aviso.textContent = "Buscando os dados oficiais mais recentes…";
  try {
    const [codigos, novidades, vigia, status] = await Promise.all([
      buscarJson("data/cclasstrib.json"), buscarJson("data/novidades.json"),
      buscarJson("data/vigia.json"), buscarJson("data/status.json"),
    ]);
    const licenciado = COBRANCA_ATIVA && LICENCA && LICENCA.ok ? LICENCA.nome : (CONFIG.escritorio && CONFIG.escritorio.nome) || "";
    const abas = montarAbasReforma({ config: CONFIG, codigos, novidades, vigia, status, hojeIso: hojeIso(), licenciado });
    const nome = `reforma-tributaria-${hojeIso()}.xlsx`;
    baixarArquivo(montarXlsx(abas), nome, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    const quando = status && status.conferidoEm ? ` Dados oficiais conferidos em ${dataBr(status.conferidoEm)}.` : "";
    aviso.textContent = `Pronto: ${nome} foi baixada. Abra no Excel ou no Google Planilhas.${quando}`;
  } catch {
    aviso.textContent = "Não deu para montar a planilha agora. Tente de novo em instantes.";
  } finally {
    botao.disabled = false;
  }
});

// Agenda: todos os próximos prazos viram lembretes no calendário (7 dias e 1 dia antes).
$("#inicio-agenda").addEventListener("click", () => {
  const proximos = (CONFIG.prazos || []).filter((p) => diasAte(p.data) >= 0);
  const aviso = $("#agenda-msg");
  aviso.hidden = false;
  if (!proximos.length) { aviso.textContent = "Não há prazos futuros para adicionar."; return; }
  const endereco = location.origin + location.pathname;
  const ics = montarAgendaIcs(proximos, { link: endereco });
  baixarArquivo(new TextEncoder().encode(ics), "prazos-reforma-tributaria.ics", "text/calendar");
  aviso.textContent = `${proximos.length} ${proximos.length === 1 ? "prazo baixado" : "prazos baixados"}. Abra o arquivo para incluir na agenda — você recebe aviso 7 dias e 1 dia antes.`;
});

// Indicar o app a um colega
(function indicar() {
  const endereco = location.origin + location.pathname;
  const texto = "Olha esse app para a Reforma Tributária: calcula o preço novo com CBS/IBS, converte a tabela de preços, " +
    "apura o crédito do estoque, acha o cClassTrib e traz as novidades oficiais. Funciona no celular: " + endereco;
  $("#inicio-indicar").href = "https://wa.me/?text=" + encodeURIComponent(texto);
})();

// Aviso de renovação do plano (10 dias antes e depois de vencer)
(function avisoPlano() {
  if (!COBRANCA_ATIVA) return;
  const codigo = armazenamento.ler(CHAVE_LICENCA);
  const validade = LICENCA && LICENCA.validade;
  const aviso = codigo && validade ? avisoVencimento(validade, hojeIso()) : null;
  if (!aviso) return;
  const el = $("#inicio-vencimento");
  const quando = aviso.vencido ? `venceu em ${dataBr(validade)}`
    : aviso.dias === 0 ? "vence hoje"
    : aviso.dias === 1 ? "vence amanhã"
    : `vence em ${aviso.dias} dias (${dataBr(validade)})`;
  el.innerHTML = `Seu acesso ${esc(quando)}. <a href="#plano">Renovar agora</a>`;
  el.hidden = false;
})();

// Checklist da virada para 2027 (marcações guardadas no aparelho)
const CHECKLIST = [
  "Fazer o inventário do estoque em 31/12/2026 (base do crédito do estoque)",
  "Conferir se o emissor de notas / ERP já preenche os campos de CBS e IBS",
  "Definir o cClassTrib e o CST de cada produto e serviço",
  "Verificar se há direito a redução de alíquota (30%, 60% ou 100%)",
  "Recalcular a tabela de preços com CBS e IBS",
  "Revisar contratos e propostas que passam de 2027 (cláusula de reajuste por tributo)",
  "Simples Nacional: avaliar a opção de recolher CBS e IBS pelo regime regular",
  "Explicar ao cliente o split payment e a nota fiscal com CBS e IBS",
];
const CHAVE_CHECKLIST = "reformaFacil.checklist2027.v1";

function textoChecklist(marcados, cliente) {
  return ["Checklist da virada para 2027 (Reforma Tributária)" + (cliente ? ` — ${cliente}` : ""), "",
    ...CHECKLIST.map((t, i) => `${marcados[i] ? "[x]" : "[ ]"} ${t}`)].join("\n");
}

(function checklist() {
  const estado = lerChecklistClientes(armazenamento.ler(CHAVE_CHECKLIST));
  const ul = $("#inicio-checklist");
  const inCliente = $("#checklist-cliente");
  inCliente.value = estado.atual;
  const marcadosDe = (nome) => estado.clientes[nome] || [];
  const feitos = (m) => CHECKLIST.filter((_, i) => m[i]).length;

  function salvar() { armazenamento.gravar(CHAVE_CHECKLIST, estado); }

  function atualizar() {
    const m = marcadosDe(estado.atual);
    $("#checklist-progresso").textContent = `${feitos(m)} de ${CHECKLIST.length}`;
    $("#checklist-whatsapp").href = "https://wa.me/?text=" + encodeURIComponent(textoChecklist(m, estado.atual));
    const nomes = Object.keys(estado.clientes).filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR"));
    $("#checklist-clientes").innerHTML = nomes.map((n) => `<button type="button" class="chip" data-cliente="${esc(n)}" aria-pressed="${n === estado.atual}">${esc(n)} · ${feitos(estado.clientes[n])}/${CHECKLIST.length}</button>`).join("");
  }
  function desenhar() {
    const m = marcadosDe(estado.atual);
    ul.innerHTML = CHECKLIST.map((t, i) => `<li><label><input type="checkbox" data-item="${i}"${m[i] ? " checked" : ""}> <span>${esc(t)}</span></label></li>`).join("");
    atualizar();
  }
  inCliente.addEventListener("input", () => {
    estado.atual = inCliente.value.trim();
    salvar();
    desenhar();
  });
  $("#checklist-clientes").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-cliente]");
    if (!b) return;
    estado.atual = b.dataset.cliente;
    inCliente.value = estado.atual;
    salvar();
    desenhar();
  });
  ul.addEventListener("change", (ev) => {
    const i = Number(ev.target.dataset.item);
    const m = [...marcadosDe(estado.atual)];
    m[i] = ev.target.checked;
    estado.clientes[estado.atual] = m;
    salvar();
    atualizar();
  });
  abrirChecklistDe = (nome) => {
    estado.atual = nome;
    inCliente.value = nome;
    salvar();
    desenhar();
    const bloco = $("#bloco-checklist");
    bloco.open = true;
    setTimeout(() => bloco.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  $("#checklist-copiar").addEventListener("click", (e) => copiarComFeedback(e.currentTarget, textoChecklist(marcadosDe(estado.atual), estado.atual)));
  $("#checklist-limpar").addEventListener("click", () => {
    delete estado.clientes[estado.atual];
    salvar();
    desenhar();
  });
  desenhar();
})();

/* =================================================================== */
/* Carteira de clientes                                                 */
/* =================================================================== */

(function telaCarteira() {
  const lista = $("#cart-lista");
  const acoes = $('[data-acoes="clientes"]');
  let linhas = [];

  function dados() {
    return {
      cart: lerCarteira(armazenamento.ler(CHAVE_CARTEIRA)),
      check: lerChecklistClientes(armazenamento.ler(CHAVE_CHECKLIST)),
    };
  }

  function desenhar() {
    const { cart, check } = dados();
    linhas = resumoCarteira(cart, check, CHECKLIST.length, CONFIG);
    const semDiag = linhas.filter((l) => !l.diagnostico).length;
    const prontos = linhas.filter((l) => !l.pendencias.length).length;
    $("#cart-mensagem").textContent = linhas.length
      ? `${linhas.length} ${linhas.length === 1 ? "cliente" : "clientes"} · ${prontos} sem pendência · ${semDiag} sem diagnóstico.`
      : "Nenhum cliente ainda. Adicione acima, ou faça um Diagnóstico com o nome do cliente.";
    lista.innerHTML = linhas.map((l, i) => `<article class="cartao cartao-cliente">
      <p class="cartao-codigo">${esc(l.nome)} ${l.regime ? `<small>${esc(l.regime)}</small>` : ""}</p>
      <p class="progresso-cliente"><span style="width:${Math.round((l.feitos / l.total) * 100)}%"></span></p>
      <p class="ajuda">Checklist ${l.feitos} de ${l.total}${l.atualizadoEm ? ` · diagnóstico de ${esc(dataBr(l.atualizadoEm))}` : ""}</p>
      ${l.pendencias.length ? `<ul class="pendencias">${l.pendencias.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : '<p class="ajuda">✓ Sem pendências.</p>'}
      <label class="sr-only" for="cart-obs-${i}">Observação</label>
      <input id="cart-obs-${i}" class="obs-cliente" type="text" maxlength="140" placeholder="Observação (opcional)" value="${esc(l.obs)}" data-cart-obs="${i}">
      <div class="linha-botoes">
        <button type="button" class="botao" data-cart-diag="${i}">Diagnóstico</button>
        <button type="button" class="botao" data-cart-check="${i}">Checklist</button>
        <button type="button" class="botao" data-cart-prop="${i}">Proposta</button>
        <button type="button" class="botao" data-cart-remover="${i}">Remover</button>
      </div>
    </article>`).join("");
    acoes.hidden = linhas.length === 0;
  }

  function adicionar() {
    const nome = $("#cart-novo").value.trim().slice(0, 60);
    if (!nome) { $("#cart-novo").focus(); return; }
    const cart = lerCarteira(armazenamento.ler(CHAVE_CARTEIRA));
    if (!cart.clientes[nome]) cart.clientes[nome] = { atualizadoEm: "" };
    armazenamento.gravar(CHAVE_CARTEIRA, cart);
    $("#cart-novo").value = "";
    desenhar();
  }
  $("#cart-adicionar").addEventListener("click", adicionar);
  $("#cart-novo").addEventListener("keydown", (ev) => { if (ev.key === "Enter") adicionar(); });

  lista.addEventListener("change", (ev) => {
    const obs = ev.target.closest("[data-cart-obs]");
    if (!obs) return;
    const nome = linhas[Number(obs.dataset.cartObs)].nome;
    const cart = lerCarteira(armazenamento.ler(CHAVE_CARTEIRA));
    cart.clientes[nome] = { ...(cart.clientes[nome] || {}), obs: obs.value.trim() };
    armazenamento.gravar(CHAVE_CARTEIRA, cart);
    linhas[Number(obs.dataset.cartObs)].obs = obs.value.trim();
  });
  lista.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    const pega = (attr) => (b.dataset[attr] !== undefined ? linhas[Number(b.dataset[attr])] : null);
    let l;
    if ((l = pega("cartDiag"))) { clientePendente = l.nome; location.hash = "#diagnostico"; }
    else if ((l = pega("cartCheck"))) {
      location.hash = "#";
      setTimeout(() => abrirChecklistDe && abrirChecklistDe(l.nome), 80);
    } else if ((l = pega("cartProp"))) {
      $("#prop-cliente").value = l.nome;
      $("#prop-cliente").dispatchEvent(new Event("input", { bubbles: true }));
      location.hash = "#proposta";
    } else if ((l = pega("cartRemover"))) {
      if (!confirm(`Remover ${l.nome} da carteira? O checklist deste cliente também é apagado.`)) return;
      const { cart, check } = dados();
      delete cart.clientes[l.nome];
      delete check.clientes[l.nome];
      if (check.atual === l.nome) check.atual = "";
      armazenamento.gravar(CHAVE_CARTEIRA, cart);
      armazenamento.gravar(CHAVE_CHECKLIST, check);
      desenhar();
    }
  });

  $("#cart-excel").addEventListener("click", () => {
    if (!linhas.length) return;
    baixarArquivo(montarXlsx([abaCarteira(linhas)]), `carteira-clientes-${hojeIso()}.xlsx`,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  });

  const textoLinha = (l) => `${l.nome}${l.regime ? ` (${l.regime})` : ""} — checklist ${l.feitos}/${l.total}\n${l.pendencias.length ? l.pendencias.map((p) => `• ${p}`).join("\n") : "✓ Sem pendências"}${l.obs ? `\nObs.: ${l.obs}` : ""}`;
  telas.clientes = {
    aoMostrar() { desenhar(); },
    texto() { return linhas.length ? "Carteira de clientes — Reforma Tributária\n\n" + linhas.map(textoLinha).join("\n\n") : ""; },
    impressao() {
      return `<h1>Carteira de clientes — Reforma Tributária</h1>
        ${linhas.map((l) => `<div class="cartao-impressao">${esc(textoLinha(l)).split("\n").map((t, k) => (k ? `<p>${t}</p>` : `<p><strong>${t}</strong></p>`)).join("")}</div>`).join("")}
        ${rodapeImpressao()}`;
    }
  };
})();

// Cópia de segurança dos dados do aparelho (arquivo .json)
(function copiaSeguranca() {
  const aviso = $("#backup-msg");
  $("#backup-baixar").addEventListener("click", () => {
    const dados = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        dados[k] = localStorage.getItem(k);
      }
    } catch { /* sem acesso */ }
    const copia = montarBackup(dados, new Date().toISOString());
    const n = Object.keys(copia.itens).length;
    baixarArquivo(new TextEncoder().encode(JSON.stringify(copia, null, 1)), `reforma-contabil-copia-${hojeIso()}.json`, "application/json");
    aviso.hidden = false;
    aviso.textContent = n
      ? `Cópia baixada (${n} ${n === 1 ? "item" : "itens"}). Guarde o arquivo; no outro aparelho, toque em “Restaurar de uma cópia”.`
      : "Ainda não há dados para copiar.";
  });
  $("#backup-arquivo").addEventListener("change", async (ev) => {
    const arquivo = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!arquivo) return;
    aviso.hidden = false;
    const r = lerBackup(await arquivo.text());
    if (!r.ok) { aviso.textContent = r.erro; return; }
    try {
      for (const [k, v] of Object.entries(r.itens)) localStorage.setItem(k, v);
    } catch {
      aviso.textContent = "Não foi possível gravar neste aparelho.";
      return;
    }
    aviso.textContent = "Dados restaurados. Recarregando…";
    setTimeout(() => location.reload(), 800);
  });
})();

// Mensagens prontas para clientes
(function mensagensProntas() {
  const inCliente = $("#mensagens-cliente");
  const lista = $("#lista-mensagens");
  const assinatura = () => {
    const prop = armazenamento.ler("reformaFacil.proposta.v1");
    return (prop && typeof prop.escritorio === "string" && prop.escritorio.trim()) || ESCRITORIO.nome || "";
  };
  const textos = () => MENSAGENS_CLIENTES.map((m) => montarMensagem(m, { cliente: inCliente.value, assinatura: assinatura() }));
  function desenhar() {
    const t = textos();
    lista.innerHTML = MENSAGENS_CLIENTES.map((m, i) => `<article class="cartao-mensagem">
      <h3>${esc(m.titulo)}</h3>
      <p class="previa-mensagem">${esc(t[i])}</p>
      <div class="linha-botoes">
        <button type="button" class="botao" data-msg-copiar="${i}">Copiar</button>
        <a class="botao" href="https://wa.me/?text=${encodeURIComponent(t[i])}" target="_blank" rel="noopener">WhatsApp</a>
      </div>
    </article>`).join("");
  }
  inCliente.addEventListener("input", desenhar);
  $("#bloco-mensagens").addEventListener("toggle", desenhar);
  lista.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-msg-copiar]");
    if (b) copiarComFeedback(b, textos()[Number(b.dataset.msgCopiar)]);
  });
  desenhar();
})();


function textoGlossario() {
  return ["Reforma Tributária — o que significa cada termo", "", ...GLOSSARIO.map(([t, d]) => `• ${t}: ${d}`)].join("\n");
}

(function glossario() {
  $("#inicio-glossario").innerHTML = GLOSSARIO.map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join("");
  $("#glossario-copiar").addEventListener("click", (e) => copiarComFeedback(e.currentTarget, textoGlossario()));
  $("#glossario-whatsapp").href = "https://wa.me/?text=" + encodeURIComponent(textoGlossario());
})();

// Instalar o app: Android/Chrome oferece o aviso; no iPhone mostramos o caminho.
(function instalar() {
  const jaInstalado = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (jaInstalado) return;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) {
    $("#instalar-ios").hidden = false;
    $("#bloco-instalar").hidden = false;
  }
  let aviso = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    aviso = e;
    $("#inicio-instalar").hidden = false;
    $("#bloco-instalar").hidden = false;
  });
  $("#inicio-instalar").addEventListener("click", async () => {
    if (!aviso) return;
    aviso.prompt();
    try { await aviso.userChoice; } catch { /* ignorado */ }
    aviso = null;
    $("#bloco-instalar").hidden = true;
  });
  window.addEventListener("appinstalled", () => { $("#bloco-instalar").hidden = true; });
})();

/* =================================================================== */
/* Assistente: entende o pedido (regras, sem IA) e entrega o resultado  */
/* =================================================================== */

let assistentePendente = null;

(function assistente() {
  const form = $("#assist-form");
  const inPergunta = $("#assist-pergunta");
  const conversa = $("#assist-conversa");
  const respostas = [];
  const cache = {};
  const ARQUIVOS = { lei: "data/lc214.json", anexos: "data/anexos-lc214.json", tabela: "data/cclasstrib.json", novidades: "data/novidades.json" };
  const SEM_DADOS = "<p>Não consegui carregar os dados. Abra o app com internet uma vez para guardar no aparelho.</p>";

  function dados(nome) {
    if (!cache[nome]) {
      cache[nome] = buscarJson(ARQUIVOS[nome]).then((d) => {
        if (!d) { delete cache[nome]; return null; }
        if (nome === "lei") d.artigos.forEach((a) => { a._busca = normalizarTexto(a.texto + " " + (a.contexto || "")); });
        if (nome === "tabela") {
          return (Array.isArray(d) ? d : (d.itens || [])).map((x) => ({
            ...x,
            reducao: x.reducao || descreverReducao(x.pRedIBS, x.pRedCBS),
            _busca: normalizarTexto(`${x.nome || ""} ${x.descricao || ""}`),
          }));
        }
        return d;
      });
    }
    return cache[nome];
  }

  // Abre a ferramenta com o campo já preenchido.
  function abrirCom(tela, seletor, valor) {
    return () => {
      if (seletor) $(seletor).value = valor;
      location.hash = "#" + tela;
      if (seletor) setTimeout(() => $(seletor).dispatchEvent(new Event("input")), 60);
    };
  }

  const textoReducao = (a) => (a.reducao === 100 ? "Alíquota zero" : `Redução de ${a.reducao}%`);
  const lista = (itens) => `<ul class="assist-lista">${itens.map((x) => `<li>${x}</li>`).join("")}</ul>`;

  const IR = {
    xml: ["Conferir nota fiscal (XML)", "Escolha os XML das notas (até 200 de uma vez). O app confere CST, cClassTrib, alíquotas e valores de IBS/CBS e aponta cada erro."],
    estoque: ["Crédito do estoque", `Cole ou envie o inventário de 31/12/2026 e o app calcula o crédito presumido, com memória de cálculo em PDF. Prazo para apropriar: ${CONFIG.prazoCreditoEstoque || "30/06/2027"}.`],
    diagnostico: ["Diagnóstico do cliente", "Responda 4 perguntas sobre o cliente e sai um relatório do que muda para ele, com o artigo da lei de cada ponto."],
    simples: ["Simples: IBS/CBS por fora?", "Com o faturamento, as compras e o DAS do cliente, o app compara ficar só no Simples ou recolher IBS/CBS por fora (regime regular)."],
    proposta: ["Proposta de honorários", "Monte a proposta da consultoria da reforma e mande em PDF ou WhatsApp."],
    clientes: ["Carteira de clientes", "Veja quem está pendente no checklist da reforma, de uma olhada só, e baixe em Excel."],
    lista: ["Lista de preços", "Cole a tabela de preços do cliente e converta tudo para CBS e IBS de uma vez."],
    "ncm-lote": ["NCM em lote", "Envie a planilha de produtos do cliente (Excel ou CSV) e o app marca quais NCM têm redução de IBS/CBS."],
  };

  async function responder(p) {
    if (p.tipo === "artigo") {
      const lei = await dados("lei");
      if (!lei) return { titulo: `Art. ${p.numero}`, html: SEM_DADOS };
      const a = lei.artigos.find((x) => x.n === p.numero);
      if (!a) return { titulo: `Art. ${p.numero}`, html: "<p>Não achei esse artigo em vigor na LC 214/2025.</p>" };
      return {
        titulo: `${a.rotulo} da LC 214/2025`,
        html: `${a.contexto ? `<p class="contexto-lei">${esc(a.contexto)}</p>` : ""}<p class="assist-texto-lei">${esc(a.texto)}</p>`,
        texto: `LC 214/2025 — ${a.rotulo}\n${a.texto}\nFonte: ${lei.url}`,
        abrir: { rotulo: "Abrir na consulta da lei", fn: () => { leiPendente = a.n; location.hash = "#lei"; } },
      };
    }

    if (p.tipo === "preco") {
      const r = calcularPrecoNovo(p.valor, p.regime, { reducao: { cbs: p.reducao, ibs: p.reducao } });
      const regime = p.regime === "presumido" ? "Lucro Presumido" : "Lucro Real";
      const linhas = [
        ["Preço atual", formatarMoeda(r.precoAtual)],
        [`Sem PIS/Cofins (${formatarPercentual(r.aliqPisCofins)})`, formatarMoeda(r.liquido)],
        [`CBS (${formatarPercentual(r.aliqCbs)})`, formatarMoeda(r.cbs)],
        [`IBS (${formatarPercentual(r.aliqIbs)})`, formatarMoeda(r.ibs)],
        ["Preço novo", formatarMoeda(r.precoNovo)],
        ["Diferença", `${formatarMoedaComSinal(r.diferenca)} (${formatarPercentualComSinal(r.diferencaPct)})`],
      ];
      const red = p.reducao ? ` · ${p.reducao === 100 ? "alíquota zero" : `redução de ${formatarNumero(p.reducao, 0)}%`}` : "";
      return {
        titulo: `Preço novo: ${formatarMoeda(r.precoNovo)}`,
        html: `<p class="ajuda">${regime}${red}. Mesma margem, tirando PIS/Cofins e somando CBS e IBS.</p>
          <ul class="detalhes">${linhas.map(([a, b]) => `<li><span>${esc(a)}</span> <strong>${esc(b)}</strong></li>`).join("")}</ul>`,
        texto: [`Preço novo (${regime}${red})`, ...linhas.map(([a, b]) => `${a}: ${b}`), AVISO_TEXTO].join("\n"),
        abrir: {
          rotulo: "Abrir no Preço novo",
          fn: () => {
            $("#preco-atual").value = formatarNumero(p.valor, 2);
            location.hash = "#preco";
            setTimeout(() => {
              $(`#tela-preco [data-regime="${p.regime}"]`).click();
              const b = $(`#tela-preco [data-red="${p.reducao}"]`);
              if (b) b.click();
              $("#preco-atual").dispatchEvent(new Event("input"));
            }, 60);
          },
        },
      };
    }

    if (p.tipo === "ncm" || p.tipo === "nbs") {
      const [d, tabela] = await Promise.all([dados("anexos"), dados("tabela")]);
      if (!d) return { titulo: p.termo, html: SEM_DADOS };
      const res = buscarNosAnexos(d.anexos, p.termo, 5);
      const codigo = /\d/.test(p.termo);
      const abrir = { rotulo: "Abrir no NCM com redução?", fn: abrirCom("ncm", "#ncm-busca", p.termo) };
      if (!res.length) {
        const msg = codigo
          ? `Não está nos anexos com redução (I a XV) da LC 214/2025. Em regra, paga IBS e CBS cheios. Confira se não cai em regime específico.`
          : `Não achei “${p.termo}” nos anexos com redução. Tente pelo código ${p.tipo === "nbs" ? "NBS" : "NCM"}.`;
        return { titulo: `${p.tipo.toUpperCase()} ${p.termo}`, html: `<p>${esc(msg)}</p>`, texto: `${p.tipo.toUpperCase()} ${p.termo}: ${msg}`, abrir };
      }
      const partes = res.map((r) => {
        const cc = cclasstribDoAnexo(tabela || [], r.anexo.romano).map((c) => c.cclasstrib);
        return {
          html: `<strong>Anexo ${esc(r.anexo.romano)} — ${esc(textoReducao(r.anexo))}</strong>${r.anexo.artigo ? ` (art. ${esc(r.anexo.artigo)})` : ""}<br>${esc(r.item.texto)}${cc.length ? `<br><small>cClassTrib: ${esc(cc.join(", "))}</small>` : ""}${r.item.ressalva ? "<br><small>Atenção: confira as condições do item.</small>" : ""}`,
          texto: `Anexo ${r.anexo.romano} — ${textoReducao(r.anexo)}${r.anexo.artigo ? ` (art. ${r.anexo.artigo})` : ""}\n${r.item.texto}${cc.length ? `\ncClassTrib: ${cc.join(", ")}` : ""}`,
        };
      });
      return {
        titulo: `${p.tipo.toUpperCase()} ${p.termo}: ${textoReducao(res[0].anexo).toLowerCase()}`,
        html: lista(partes.map((x) => x.html)),
        texto: [`${p.tipo.toUpperCase()} ${p.termo} — LC 214/2025`, "", ...partes.map((x) => x.texto + "\n"), AVISO_TEXTO].join("\n"),
        abrir,
      };
    }

    if (p.tipo === "codigo") {
      const tabela = await dados("tabela");
      if (!tabela) return { titulo: "cClassTrib", html: SEM_DADOS };
      const res = buscarCodigos(tabela, p.termo, 5);
      const abrir = { rotulo: "Abrir no Achar o código", fn: abrirCom("codigo", "#codigo-busca", p.termo) };
      if (!res.length) return { titulo: "Código não encontrado", html: "<p>Não achei na tabela oficial do cClassTrib. Tente outra palavra (ex.: remédio, escola, aluguel).</p>", abrir };
      return {
        titulo: res.length === 1 ? "1 código cClassTrib" : `${res.length} códigos cClassTrib`,
        html: lista(res.map((x) => `<strong>${esc(x.cclasstrib)}</strong> · CST ${esc(x.cst)} · ${esc(x.reducao)}<br>${esc(x.descricao)}`)),
        texto: [`cClassTrib — ${p.termo}`, "", ...res.map((x) => `${x.cclasstrib} (CST ${x.cst}) — ${x.reducao}\n${x.descricao}\n`), AVISO_TEXTO].join("\n"),
        abrir,
      };
    }

    if (p.tipo === "prazos") {
      const ps = textoPrazos(CONFIG.prazos, hojeIso());
      return {
        titulo: "Calendário da reforma",
        html: lista(ps.map((x) => `<strong>${esc(x.data)}</strong> (${esc(x.quando)})<br>${esc(x.texto)}`)),
        texto: ["Calendário da Reforma Tributária", "", ...ps.map((x) => `• ${x.data} (${x.quando}): ${x.texto}`)].join("\n"),
      };
    }

    if (p.tipo === "mensagem") {
      const m = acharMensagem(p.termo);
      if (!m) {
        return {
          titulo: "Mensagens prontas para clientes",
          html: `<p>Qual delas?</p><div class="lista-clientes">${MENSAGENS_CLIENTES.map((x) => `<button type="button" class="chip" data-assist-perguntar="${esc("mensagem " + x.titulo)}">${esc(x.titulo)}</button>`).join("")}</div>`,
        };
      }
      const prop = armazenamento.ler("reformaFacil.proposta.v1");
      const assinatura = (prop && typeof prop.escritorio === "string" && prop.escritorio.trim()) || ESCRITORIO.nome || "";
      const t = montarMensagem(m, { assinatura });
      return { titulo: m.titulo, html: `<p class="previa-mensagem">${esc(t)}</p>`, texto: t };
    }

    if (p.tipo === "novidades") {
      const [d, notas] = await Promise.all([dados("novidades"), notasTecnicasRecentes()]);
      const itens = [...notas, ...((d && d.itens) || [])]
        .filter((n) => /^https:\/\//.test(n.link || ""))
        .sort((a, b) => String(b.data).localeCompare(String(a.data)))
        .slice(0, 5);
      if (!itens.length) return { titulo: "Novidades oficiais", html: SEM_DADOS };
      return {
        titulo: "Últimas novidades oficiais",
        html: lista(itens.map((n) => `<a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.titulo)}</a><br><small>${esc(dataBr(n.data))} · ${esc(n.fonte)}</small>`)),
        texto: ["Novidades oficiais da Reforma Tributária", "", ...itens.map((n) => `• ${n.titulo} (${n.fonte}, ${dataBr(n.data)})\n  ${n.link}`)].join("\n"),
      };
    }

    if (p.tipo === "ir") {
      const [nome, explicacao] = IR[p.tela];
      const g = termoDoGlossario(p.pergunta || "");
      const tela = p.tela === "ncm-lote" ? "ncm" : p.tela;
      return {
        titulo: nome,
        html: `${g ? `<p><strong>${esc(g[0])}:</strong> ${esc(g[1])}</p>` : ""}<p>${esc(explicacao)}</p>`,
        texto: g ? `${g[0]}: ${g[1]}` : "",
        abrir: {
          rotulo: `Abrir: ${nome}`,
          fn: () => { location.hash = "#" + tela; if (p.tela === "ncm-lote") setTimeout(() => { $("#ncm-lote").open = true; $("#ncm-lote").scrollIntoView({ block: "start" }); }, 60); },
        },
      };
    }

    // Definição ou busca geral: glossário + lei + anexos + códigos.
    const [lei, anexos, tabela] = await Promise.all([dados("lei"), dados("anexos"), dados("tabela")]);
    const blocos = [], textos = [];
    if (p.glossario) {
      blocos.push(`<p><strong>${esc(p.glossario[0])}:</strong> ${esc(p.glossario[1])}</p>`);
      textos.push(`${p.glossario[0]}: ${p.glossario[1]}`);
    }
    const arts = lei ? buscarNaLei(lei.artigos, p.termo, 3) : [];
    if (arts.length) {
      blocos.push(`<p class="assist-sub">Na lei (LC 214/2025)</p>` + lista(arts.map((a) =>
        `<button type="button" class="link-botao" data-assist-perguntar="${esc("art. " + a.n)}">${esc(a.rotulo)}</button>: ${esc(trechoDaLei(a.texto, p.termo, 180))}`)));
      textos.push("Na LC 214/2025:\n" + arts.map((a) => `• ${a.rotulo}: ${trechoDaLei(a.texto, p.termo, 180)}`).join("\n"));
    }
    if (p.tipo === "busca") {
      const nos = anexos ? buscarNosAnexos(anexos.anexos, p.termo, 3) : [];
      if (nos.length) {
        blocos.push(`<p class="assist-sub">Nos anexos com redução</p>` + lista(nos.map((r) => `<strong>Anexo ${esc(r.anexo.romano)} — ${esc(textoReducao(r.anexo))}</strong>: ${esc(r.item.texto)}`)));
        textos.push("Nos anexos com redução:\n" + nos.map((r) => `• Anexo ${r.anexo.romano} — ${textoReducao(r.anexo)}: ${r.item.texto}`).join("\n"));
      }
      const cods = tabela ? buscarCodigos(tabela, p.termo, 3) : [];
      if (cods.length) {
        blocos.push(`<p class="assist-sub">Na tabela cClassTrib</p>` + lista(cods.map((x) => `<strong>${esc(x.cclasstrib)}</strong> · ${esc(x.reducao)}: ${esc(x.descricao)}`)));
        textos.push("Na tabela cClassTrib:\n" + cods.map((x) => `• ${x.cclasstrib} — ${x.reducao}: ${x.descricao}`).join("\n"));
      }
    }
    if (!blocos.length) {
      return {
        titulo: "Não achei",
        html: `<p>Não achei nada sobre isso. Tente com outras palavras, ou um destes pedidos:</p>${exemplosHtml()}`,
      };
    }
    return {
      titulo: p.glossario ? p.glossario[0] : "O que achei",
      html: blocos.join(""),
      texto: textos.join("\n\n"),
      abrir: arts.length ? { rotulo: "Ver tudo na consulta da lei", fn: () => { leiPendente = p.termo; location.hash = "#lei"; } } : null,
    };
  }

  const EXEMPLOS = ["NCM 0402.10.10", "Art. 381", "Preço 100 presumido", "O que é split payment", "cClassTrib de remédio", "Prazos", "Mensagem do inventário", "Novidades"];
  function exemplosHtml() {
    return `<div class="lista-clientes">${EXEMPLOS.map((x) => `<button type="button" class="chip" data-assist-perguntar="${esc(x)}">${esc(x)}</button>`).join("")}</div>`;
  }
  $("#assist-exemplos").innerHTML = exemplosHtml();

  function desenhar() {
    conversa.innerHTML = respostas.map((r, i) => `<article class="cartao cartao-assist">
      <p class="assist-pergunta">${esc(r.pergunta)}</p>
      <h2 class="cartao-codigo">${esc(r.titulo)}</h2>
      ${r.html}
      <div class="linha-botoes">
        ${r.abrir ? `<button type="button" class="botao" data-assist-abrir="${i}">${esc(r.abrir.rotulo)}</button>` : ""}
        ${r.texto ? `<button type="button" class="botao" data-assist-copiar="${i}">Copiar</button>
        <a class="botao" href="https://wa.me/?text=${encodeURIComponent(r.texto)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
      </div>
    </article>`).join("");
  }

  async function perguntar(texto) {
    const pergunta = String(texto || "").trim();
    if (!pergunta) { inPergunta.focus(); return; }
    const p = interpretarPedido(pergunta);
    p.pergunta = pergunta;
    let r;
    try { r = await responder(p); } catch { r = { titulo: "Não consegui", html: SEM_DADOS }; }
    respostas.unshift({ pergunta, ...r });
    respostas.length = Math.min(respostas.length, 15);
    desenhar();
    inPergunta.value = "";
    conversa.firstElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  form.addEventListener("submit", (e) => { e.preventDefault(); perguntar(inPergunta.value); });

  document.addEventListener("click", (e) => {
    const perg = e.target.closest("[data-assist-perguntar]");
    if (perg) { perguntar(perg.dataset.assistPerguntar); return; }
    const abrir = e.target.closest("[data-assist-abrir]");
    if (abrir) { respostas[Number(abrir.dataset.assistAbrir)].abrir.fn(); return; }
    const cop = e.target.closest("[data-assist-copiar]");
    if (cop) copiarComFeedback(cop, respostas[Number(cop.dataset.assistCopiar)].texto);
  });

  // Caixa rápida da tela inicial.
  $("#inicio-assist-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = $("#inicio-assist").value.trim();
    if (!v) { location.hash = "#assistente"; return; }
    assistentePendente = v;
    $("#inicio-assist").value = "";
    location.hash = "#assistente";
  });

  telas.assistente = {
    aoMostrar() {
      if (assistentePendente) { const v = assistentePendente; assistentePendente = null; perguntar(v); }
    },
    texto() { return respostas[0] ? respostas[0].texto || "" : ""; },
  };
})();

// Aviso quando o aparelho está sem internet (o app continua funcionando)
function avisoInternet() { $("#aviso-offline").hidden = navigator.onLine !== false; }
window.addEventListener("online", avisoInternet);
window.addEventListener("offline", avisoInternet);
avisoInternet();

mostrarPrazos();
mostrarLinks();
mostrarNovidades();
mostrarMudancaLei();

$$("[data-versao-regras]").forEach((el) => {
  el.textContent = `Regras de ${CONFIG.versaoRegras} — confira antes de usar.`;
});

mostrarTela();

// PWA: funciona offline depois da primeira visita (só em https ou localhost).
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => { /* sem PWA: app segue funcionando */ });
  });
}
