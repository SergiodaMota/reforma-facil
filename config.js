// ÚNICO lugar para editar alíquotas e percentuais.
// Ao mudar qualquer valor, atualize também "versaoRegras".
export const CONFIG = {
  versaoRegras: "Dezembro/2026",
  cbs: 0.104,            // CBS 2027: referência 10,5% (Res. Senado 61/2026) menos 0,1 p.p.
  ibs: 0.001,            // IBS em fase de teste 2027–2028
  pisCofins: {
    real: 0.0925,        // não cumulativo (1,65% + 7,6%)
    presumido: 0.0365    // cumulativo (0,65% + 3%)
  },
  creditoEstoque: 0.0925, // percentual do crédito presumido sobre estoque adquirido no País
  dataBaseEstoque: "31/12/2026" // data-base do inventário de abertura
};
