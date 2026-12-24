// Cálculo do salário líquido CLT, sem DOM e sem rede (testável em Node: salario-calculo.test.js).
// As tabelas (INSS, IRRF, dependente, desconto simplificado, redução da Lei 15.270) NÃO ficam aqui: vêm de
// tabelas-clt.js, que é carregado antes. Em Node, o teste injeta as mesmas funções em `criar()`.
(function (raiz) {
  "use strict";

  function criar(T) {
    const { TABELAS_CLT, calcularINSS, tabelaIRRF, reducaoIRRF } = T;

    const centavos = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
    const nao_negativo = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

    // Limite legal do desconto de vale-transporte: 6% do salário básico (Lei 7.418/1985).
    const LIMITE_VT = 0.06;

    // Faixa da tabela do IRRF em que a base cai (para mostrar a alíquota marginal).
    function faixaIRRF(base) {
      return TABELAS_CLT.irrf.find((f) => base <= f.ate) || TABELAS_CLT.irrf[TABELAS_CLT.irrf.length - 1];
    }

    // entrada: { bruto, horasExtras, adicionalHE (50|100), jornada (horas/mês), dependentes, pensao,
    //            vtAuto (bool), vt, va, planoSaude, planoOdonto, sindicato }
    function calcularSalario(entrada) {
      const bruto = nao_negativo(entrada.bruto);
      const jornada = nao_negativo(entrada.jornada) || 220;
      const horasExtras = nao_negativo(entrada.horasExtras);
      const adicional = nao_negativo(entrada.adicionalHE) || 50;
      const dependentes = Math.min(20, Math.floor(nao_negativo(entrada.dependentes)));
      const pensao = nao_negativo(entrada.pensao);

      // Horas extras: valor da hora normal x (1 + adicional). Não inclui o DSR (reflexo no descanso semanal).
      const valorHE = centavos(horasExtras * (bruto / jornada) * (1 + adicional / 100));
      const proventos = centavos(bruto + valorHE);

      // INSS e IRRF incidem sobre o salário + horas extras.
      const inss = centavos(calcularINSS(proventos));

      // IRRF: a base usa a MAIOR entre as deduções legais (INSS + dependentes + pensão) e o desconto simplificado.
      const deducaoLegal = centavos(inss + dependentes * TABELAS_CLT.dependente + pensao);
      const usouSimplificado = TABELAS_CLT.descontoSimplificado > deducaoLegal;
      const deducao = usouSimplificado ? TABELAS_CLT.descontoSimplificado : deducaoLegal;
      const baseIR = centavos(Math.max(0, proventos - deducao));
      const impostoTabela = centavos(Math.max(0, tabelaIRRF(baseIR)));
      const reducao = centavos(Math.min(impostoTabela, reducaoIRRF(proventos)));
      const irrf = centavos(Math.max(0, impostoTabela - reducao));
      const faixa = faixaIRRF(baseIR);

      // Vale-transporte: com "até 6%", desconta o MENOR entre o VT informado e 6% do salário (se nada informado, 6%).
      let vt = nao_negativo(entrada.vt);
      if (entrada.vtAuto) {
        const teto = centavos(bruto * LIMITE_VT);
        vt = vt > 0 ? Math.min(vt, teto) : teto;
      }
      const va = nao_negativo(entrada.va);
      const planoSaude = nao_negativo(entrada.planoSaude);
      const planoOdonto = nao_negativo(entrada.planoOdonto);
      const sindicato = nao_negativo(entrada.sindicato);
      const outros = centavos(vt + va + planoSaude + planoOdonto + sindicato);

      const totalDescontos = centavos(inss + irrf + pensao + outros);
      const liquido = centavos(proventos - totalDescontos);

      return {
        bruto, valorHE, proventos, dependentes, pensao,
        inss, aliquotaEfetivaINSS: proventos > 0 ? inss / proventos : 0,
        deducaoLegal, usouSimplificado, deducao, baseIR, impostoTabela, reducao, irrf,
        aliquotaEfetivaIRRF: proventos > 0 ? irrf / proventos : 0,
        aliquotaMarginalIRRF: faixa.aliquota,
        vt, va, planoSaude, planoOdonto, sindicato, outros,
        totalDescontos, liquido,
        pctLiquido: proventos > 0 ? liquido / proventos : 0,
      };
    }

    return { calcularSalario, LIMITE_VT };
  }

  const api = { criar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  raiz.SalarioCalculo = api;
})(typeof window !== "undefined" ? window : globalThis);
