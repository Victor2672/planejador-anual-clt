// Tabelas oficiais usadas pelas calculadoras CLT (Salário Líquido, 13º, Férias).
//
// COMO ATUALIZAR (uma vez por ano, em janeiro): troque os números abaixo, ajuste `ano` e `revisadoEm`.
//
// Fontes (conferidas em 03/11/2026):
//   INSS  — gov.br/inss › tabela de contribuição mensal (Portaria Interministerial MPS/MF nº 13/2026)
//   IRRF  — gov.br/receitafederal › Meu Imposto de Renda › Tabelas (tabela mensal desde jan/2026,
//           desconto simplificado mensal e redução da Lei 15.270/2025)
const TABELAS_CLT = Object.freeze({
  ano: 2026,
  revisadoEm: "2026-11-03",

  // INSS progressivo na forma "atalho": alíquota da faixa sobre o valor TOTAL menos a parcela a deduzir
  // (matematicamente idêntica a somar faixa por faixa). Acima da última faixa vale o teto.
  inss: Object.freeze([
    Object.freeze({ ate: 1621.00, aliquota: 0.075, deduzir: 0 }),
    Object.freeze({ ate: 2902.84, aliquota: 0.09, deduzir: 24.32 }),
    Object.freeze({ ate: 4354.27, aliquota: 0.12, deduzir: 111.40 }),
    Object.freeze({ ate: 8475.55, aliquota: 0.14, deduzir: 198.49 }),
  ]),
  inssTeto: 988.09, // desconto máximo mensal (salário a partir de R$ 8.475,55)

  // IRRF: tabela progressiva mensal (base de cálculo = rendimento menos deduções).
  irrf: Object.freeze([
    Object.freeze({ ate: 2428.80, aliquota: 0, deduzir: 0 }), // faixa isenta
    Object.freeze({ ate: 2826.65, aliquota: 0.075, deduzir: 182.16 }),
    Object.freeze({ ate: 3751.05, aliquota: 0.15, deduzir: 394.16 }),
    Object.freeze({ ate: 4664.68, aliquota: 0.225, deduzir: 675.49 }),
    Object.freeze({ ate: Infinity, aliquota: 0.275, deduzir: 908.73 }),
  ]),
  dependente: 189.59, // dedução mensal por dependente
  descontoSimplificado: 607.20, // alternativa às deduções legais (vale a maior das duas, no salário do mês)

  // Redução da Lei 15.270/2025 (art. 3º-A da Lei 9.250/1995), sobre os rendimentos tributáveis do mês:
  //   até `isentoAte`            → redução de até `maximo` (o imposto da tabela zera);
  //   de `isentoAte` a `ate`     → `base − fator × rendimentos` (decresce até zerar);
  //   acima de `ate`             → sem redução.
  reducao: Object.freeze({ isentoAte: 5000, maximo: 312.89, ate: 7350, base: 978.62, fator: 0.133145 }),
});

// INSS do mês. Mesma conta de antes, agora lida da tabela.
function calcularINSS(valor) {
  for (const faixa of TABELAS_CLT.inss) {
    if (valor <= faixa.ate) return valor * faixa.aliquota - faixa.deduzir;
  }
  return TABELAS_CLT.inssTeto;
}

// Imposto da tabela progressiva (antes da redução).
function tabelaIRRF(baseIR) {
  for (const faixa of TABELAS_CLT.irrf) {
    if (baseIR <= faixa.ate) return baseIR * faixa.aliquota - faixa.deduzir;
  }
  return 0; // inalcançável: a última faixa vai até Infinity
}

// Redução da Lei 15.270/2025 para o rendimento informado.
function reducaoIRRF(rendimento) {
  const r = TABELAS_CLT.reducao;
  if (rendimento <= r.isentoAte) return r.maximo;
  if (rendimento <= r.ate) return Math.max(0, r.base - r.fator * rendimento);
  return 0;
}
