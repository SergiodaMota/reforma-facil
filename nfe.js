// Conferência de IBS/CBS em XML de NF-e/NFC-e (layout da NT 2025.002).
// Tudo roda no aparelho: o XML não sai do celular/computador.
import { buscarNosAnexos, cclasstribDoAnexo } from "./calculos.js";

// ---------- Leitura do XML (sem bibliotecas; também roda no Node) ----------
const ENTIDADES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
function texto(v) {
  return String(v ?? "")
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
      if (e[0] === "#") return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
      return ENTIDADES[e] ?? m;
    })
    .trim();
}

/** Conteúdo do primeiro <nome>…</nome> dentro de `bloco` (aceita prefixo de namespace). */
export function tag(bloco, nome) {
  if (!bloco) return null;
  const m = String(bloco).match(new RegExp(`<(?:\\w+:)?${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${nome}>`));
  return m ? m[1] : null;
}
const num = (v) => (v === null || v === undefined || v === "" ? null : Number(texto(v)));

function grupoTributo(bloco, aliq, valor) {
  if (!bloco) return null;
  const red = tag(bloco, "gRed");
  return {
    aliquota: num(tag(bloco, aliq)),
    reducao: red ? num(tag(red, "pRedAliq")) : null,
    efetiva: red ? num(tag(red, "pAliqEfet")) : null,
    valor: num(tag(bloco, valor)),
    diferimento: Boolean(tag(bloco, "gDif")),
  };
}

export function lerNfe(xml) {
  const s = String(xml || "");
  const inf = tag(s, "infNFe");
  if (!inf) return { ok: false, erro: "Não é um XML de NF-e/NFC-e (falta o grupo infNFe)." };
  const chave = (s.match(/<(?:\w+:)?infNFe[^>]*\sId="(?:NFe)?(\d{44})"/) || [])[1] || "";
  const ide = tag(inf, "ide") || "";
  const emit = tag(inf, "emit") || "";
  const dest = tag(inf, "dest") || "";
  const total = tag(inf, "total") || "";
  const itens = [];
  const reDet = /<(?:\w+:)?det\s[^>]*nItem="(\d+)"[^>]*>([\s\S]*?)<\/(?:\w+:)?det>/g;
  let m;
  while ((m = reDet.exec(inf))) {
    const det = m[2];
    const prod = tag(det, "prod") || "";
    const grupo = tag(tag(det, "imposto"), "IBSCBS");
    let ibscbs = null;
    if (grupo !== null) {
      const g = tag(grupo, "gIBSCBS");
      ibscbs = {
        cst: texto(tag(grupo, "CST")),
        cclasstrib: texto(tag(grupo, "cClassTrib")),
        base: g ? num(tag(g, "vBC")) : null,
        ibsUf: g ? grupoTributo(tag(g, "gIBSUF"), "pIBSUF", "vIBSUF") : null,
        ibsMun: g ? grupoTributo(tag(g, "gIBSMun"), "pIBSMun", "vIBSMun") : null,
        cbs: g ? grupoTributo(tag(g, "gCBS"), "pCBS", "vCBS") : null,
        temValores: Boolean(g),
      };
    }
    itens.push({
      n: Number(m[1]),
      codigo: texto(tag(prod, "cProd")),
      descricao: texto(tag(prod, "xProd")),
      ncm: texto(tag(prod, "NCM")).replace(/\D/g, ""),
      cfop: texto(tag(prod, "CFOP")),
      valor: num(tag(prod, "vProd")),
      ibscbs,
    });
  }
  const totIbsCbs = tag(total, "IBSCBSTot");
  return {
    ok: true,
    chave,
    modelo: texto(tag(ide, "mod")),
    numero: texto(tag(ide, "nNF")),
    serie: texto(tag(ide, "serie")),
    emissao: texto(tag(ide, "dhEmi") || tag(ide, "dEmi")).slice(0, 10),
    emitente: { nome: texto(tag(emit, "xNome")), cnpj: texto(tag(emit, "CNPJ") || tag(emit, "CPF")), crt: texto(tag(emit, "CRT")) },
    destinatario: { nome: texto(tag(dest, "xNome")), doc: texto(tag(dest, "CNPJ") || tag(dest, "CPF")) },
    valorTotal: num(tag(tag(total, "ICMSTot"), "vNF")),
    totalIbs: totIbsCbs ? num(tag(tag(totIbsCbs, "gIBS"), "vIBS")) : null,
    totalCbs: totIbsCbs ? num(tag(tag(totIbsCbs, "gCBS"), "vCBS")) : null,
    itens,
  };
}

// ---------- Regras de conferência ----------
// Alíquotas cheias (antes de redução) por ano de emissão: LC 214/2025, arts. 343, 344 e 346.
export function aliquotasDoAno(ano, cbs2027) {
  if (ano === 2026) return { cbs: 0.9, ibsUf: 0.1, ibsMun: 0, base: "arts. 346 e 343" };
  if (ano === 2027) return { cbs: cbs2027 ?? null, ibsUf: 0.05, ibsMun: 0.05, base: "arts. 347 e 344" };
  if (ano === 2028) return { cbs: null, ibsUf: 0.05, ibsMun: 0.05, base: "art. 344" };
  return null;
}

const pctBr = (n) => `${Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%`;
const moedaBr = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const perto = (a, b, tol) => Math.abs(a - b) <= tol;

/**
 * Confere cada item. Devolve { nota, itens: [{ ...item, alertas: [{ nivel: "erro"|"aviso", texto }] }], erros, avisos }.
 * opcoes: { tabela (cclasstrib.json → itens), anexos (anexos-lc214.json → anexos), cbs2027 (em %) }
 */
export function conferirNfe(nota, { tabela = [], anexos = [], cbs2027 = null } = {}) {
  const porCodigo = new Map((tabela || []).map((x) => [String(x.cclasstrib), x]));
  const ano = Number(String(nota.emissao || "").slice(0, 4)) || null;
  const esperado = aliquotasDoAno(ano, cbs2027);
  const itens = nota.itens.map((item) => {
    const alertas = [];
    const erro = (t) => alertas.push({ nivel: "erro", texto: t });
    const aviso = (t) => alertas.push({ nivel: "aviso", texto: t });
    const ic = item.ibscbs;
    if (!ic) {
      aviso("Sem o grupo IBS/CBS (CST e cClassTrib). Confira se ele já é exigido para este emitente.");
    } else {
      const oficial = porCodigo.get(ic.cclasstrib);
      if (!ic.cclasstrib) erro("cClassTrib não informado.");
      else if (!oficial) erro(`cClassTrib ${ic.cclasstrib} não existe na tabela oficial.`);
      else if (ic.cst && oficial.cst && ic.cst !== oficial.cst) erro(`CST ${ic.cst} não combina com o cClassTrib ${ic.cclasstrib} (a tabela oficial pede CST ${oficial.cst}).`);

      if (ic.temValores) {
        const base = ic.base;
        const grupos = [["CBS", ic.cbs, "cbs", oficial ? oficial.pRedCBS : null], ["IBS estadual", ic.ibsUf, "ibsUf", oficial ? oficial.pRedIBS : null], ["IBS municipal", ic.ibsMun, "ibsMun", oficial ? oficial.pRedIBS : null]];
        for (const [nome, g, chaveAno, redOficial] of grupos) {
          if (!g || g.aliquota === null) continue;
          // Alíquota cheia do ano
          if (esperado && esperado[chaveAno] !== null && !perto(g.aliquota, esperado[chaveAno], 0.00005)) {
            aviso(`${nome}: alíquota de ${pctBr(g.aliquota)}; a prevista para ${ano} é ${pctBr(esperado[chaveAno])} (LC 214/2025, ${esperado.base}).`);
          }
          // Redução do cClassTrib
          const efetiva = g.efetiva !== null ? g.efetiva : g.aliquota;
          if (redOficial !== null && redOficial !== undefined && !g.diferimento) {
            const deveria = g.aliquota * (1 - Number(redOficial) / 100);
            if (!perto(efetiva, deveria, 0.0001)) {
              erro(`${nome}: alíquota efetiva de ${pctBr(efetiva)}, mas o cClassTrib ${ic.cclasstrib} prevê ${redOficial ? `redução de ${redOficial}%` : "alíquota cheia"} (${pctBr(Math.round(deveria * 10000) / 10000)}).`);
            }
          }
          // Conta do valor
          if (base !== null && g.valor !== null && !g.diferimento) {
            const calculado = Math.round(base * efetiva) / 100;
            if (!perto(g.valor, calculado, 0.011)) erro(`${nome}: valor de ${moedaBr(g.valor)}, mas ${moedaBr(base)} × ${pctBr(efetiva)} dá ${moedaBr(calculado)}.`);
          }
        }
      }

      // NCM x anexos de redução da LC 214/2025
      if (item.ncm.length >= 4 && Array.isArray(anexos) && anexos.length) {
        const achados = buscarNosAnexos(anexos, item.ncm, 50).filter(({ item: it }) =>
          it.codigos.some((c) => c.tipo === "ncm" && !c.excluir && item.ncm.startsWith(c.c)));
        const redNota = oficial ? Math.max(Number(oficial.pRedCBS) || 0, Number(oficial.pRedIBS) || 0) : 0;
        const melhor = achados.reduce((a, r) => (!a || r.anexo.reducao > a.anexo.reducao ? r : a), null);
        if (melhor && melhor.anexo.reducao > redNota && oficial) {
          const cods = cclasstribDoAnexo(tabela, melhor.anexo.romano).map((c) => c.cclasstrib);
          aviso(`O NCM ${item.ncm} aparece no Anexo ${melhor.anexo.romano}, item ${melhor.item.item} (${melhor.anexo.reducao === 100 ? "alíquota zero" : `redução de ${melhor.anexo.reducao}%`}, art. ${melhor.anexo.artigo}). A nota usa cClassTrib ${ic.cclasstrib}${cods.length ? `; o do anexo é ${cods.join(" ou ")}` : ""}. Confira as condições do item.`);
        }
        const anexoDoCodigo = oficial && (String(oficial.descricao).match(/Anexo ([IVX]+)(?![IVX])/) || [])[1];
        if (anexoDoCodigo && anexos.some((a) => a.romano === anexoDoCodigo) && !achados.some((r) => r.anexo.romano === anexoDoCodigo)) {
          aviso(`O cClassTrib ${ic.cclasstrib} é do Anexo ${anexoDoCodigo}, mas o NCM ${item.ncm} não aparece nesse anexo.`);
        }
      }
    }
    return { ...item, alertas };
  });
  const erros = itens.reduce((s, i) => s + i.alertas.filter((a) => a.nivel === "erro").length, 0);
  const avisos = itens.reduce((s, i) => s + i.alertas.filter((a) => a.nivel === "aviso").length, 0);
  return { nota, itens, erros, avisos };
}

/** Aba de planilha (formato de planilha.js) com todos os itens conferidos. */
export function abaConferencia(conferencias) {
  const linhas = [["Nota", "Emissão", "Emitente", "Item", "Produto", "NCM", "CST", "cClassTrib", "Base", "CBS", "IBS", "Situação", "O que conferir"]];
  for (const c of conferencias) {
    const n = c.nota;
    const [a, m, d] = String(n.emissao).split("-");
    for (const i of c.itens) {
      const ic = i.ibscbs || {};
      const valorIbs = (ic.ibsUf?.valor || 0) + (ic.ibsMun?.valor || 0);
      linhas.push([
        `${n.numero}${n.serie ? "/" + n.serie : ""}`,
        d ? `${d}/${m}/${a}` : "",
        n.emitente.nome,
        i.n,
        i.descricao,
        i.ncm,
        ic.cst || "",
        ic.cclasstrib || "",
        ic.base !== null && ic.base !== undefined ? { v: ic.base, estilo: "moeda" } : "",
        ic.cbs?.valor !== null && ic.cbs?.valor !== undefined ? { v: ic.cbs.valor, estilo: "moeda" } : "",
        ic.temValores ? { v: Math.round(valorIbs * 100) / 100, estilo: "moeda" } : "",
        i.alertas.some((x) => x.nivel === "erro") ? "Erro" : i.alertas.length ? "Conferir" : "OK",
        { v: i.alertas.map((x) => x.texto).join(" | "), estilo: "quebra" },
      ]);
    }
  }
  return { nome: "Conferência NF-e", linhas, larguras: [10, 11, 28, 6, 36, 11, 6, 11, 12, 12, 12, 10, 70], linhaCabecalho: 0 };
}
