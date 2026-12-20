// ÚNICO lugar para editar alíquotas e percentuais.
// Ao mudar qualquer valor, atualize também "versaoRegras".
export const CONFIG = {
  versaoRegras: "Dezembro/2026",
  cbs: 0.104,            // CBS 2027: referência 10,5% (Res. Senado 61/2026, DOU 11/12/2026) menos 0,1 p.p.
  ibs: 0.001,            // IBS em fase de teste 2027–2028
  pisCofins: {
    real: 0.0925,        // não cumulativo (1,65% + 7,6%)
    presumido: 0.0365    // cumulativo (0,65% + 3%)
  },
  creditoEstoque: 0.0925, // percentual do crédito presumido sobre estoque adquirido no País
  dataBaseEstoque: "31/12/2026", // data-base do inventário de abertura
  parcelasCreditoEstoque: 12,     // crédito usado em parcelas mensais (LC 214/2025, art. 381)
  prazoCreditoEstoque: "30/06/2027", // prazo para apropriar o crédito

  // Calendário da transição (mostrado na tela inicial com "faltam X dias").
  // Se a reforma for adiada, mude só as datas aqui. Data no formato AAAA-MM-DD.
  prazos: [
    { data: "2027-01-01", texto: "CBS começa (10,4%), PIS/Cofins acabam e o IBS entra em teste (0,1%)." },
    { data: "2027-06-30", texto: "Último dia para apropriar o crédito de CBS sobre o estoque de 31/12/2026." },
    { data: "2029-01-01", texto: "ICMS e ISS começam a cair (10% por ano até 2032) e o IBS sobe." },
    { data: "2033-01-01", texto: "ICMS e ISS acabam: IBS e CBS passam a valer por inteiro." }
  ],

  // Links oficiais (tela inicial → "Links oficiais").
  links: [
    { nome: "Receita Federal — notícias", url: "https://www.gov.br/receitafederal/pt-br/assuntos/noticias" },
    { nome: "Ministério da Fazenda — Reforma Tributária", url: "https://www.gov.br/fazenda/pt-br/acesso-a-informacao/acoes-e-programas/reforma-tributaria" },
    { nome: "Ministério da Fazenda — notícias", url: "https://www.gov.br/fazenda/pt-br/assuntos/noticias" },
    { nome: "Comitê Gestor do IBS", url: "https://www.cgibs.gov.br/" },
    { nome: "Calculadora de Tributos (CBS/IBS)", url: "https://piloto-cbs.tributos.gov.br/servico/calculadora-consumo/" },
    { nome: "Portal da NF-e (notas técnicas)", url: "https://www.nfe.fazenda.gov.br/portal/principal.aspx" },
    { nome: "NFS-e Nacional", url: "https://www.gov.br/nfse/pt-br" },
    { nome: "Simples Nacional", url: "https://www8.receita.fazenda.gov.br/SimplesNacional/" },
    { nome: "e-CAC (Centro Virtual de Atendimento)", url: "https://cav.receita.fazenda.gov.br/" },
    { nome: "Lei Complementar 214/2025 (texto da lei)", url: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm" },
    { nome: "Diário Oficial da União", url: "https://www.in.gov.br/" },
    { nome: "Senado — notícias", url: "https://www12.senado.leg.br/noticias" },
    { nome: "Conselho Federal de Contabilidade (CFC)", url: "https://cfc.org.br/" }
  ],

  // Marca do escritório (opcional). Preenchida, aparece na tela inicial,
  // nos textos do WhatsApp e nos PDFs — cada compartilhamento divulga o escritório.
  escritorio: {
    nome: "",       // ex.: "Contabilidade Exemplo"
    whatsapp: "",   // com DDD, só números, ex.: "11999998888"
    site: ""        // opcional, ex.: "https://contabilidadeexemplo.com.br"
  }
};
