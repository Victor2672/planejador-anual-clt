// Planejador de renda anual CLT: monta os 12 meses do ano (salário, férias, 13º e FGTS) a partir de poucos dados.
// Sem DOM e sem rede (testável em Node: planejador-calculo.test.js). As tabelas oficiais vêm de tabelas-clt.js e o
// salário mensal líquido vem do mesmo motor da calculadora de Salário Líquido (salario-calculo.js): nada de tabela
// ou fórmula de INSS/IRRF duplicada aqui.
//
// SIMPLIFICAÇÕES (todas ditas na página): férias e 13º são tratados como rendimentos SEPARADOS do salário do mês, cada
// um com INSS e IRRF pela tabela mensal (como a calculadora de 13º do site); o 13º usa o salário de dezembro e vale
// o ano inteiro; as férias começam no 1º dia do mês escolhido; o abono pecuniário não paga INSS nem IRRF; o FGTS é
// 8% sobre salário, férias com 1/3 e 13º (não vai para o bolso, fica na conta do FGTS).
(function (raiz) {
  "use strict";

  const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const ALIQUOTA_FGTS = 0.08;

  function criar(T, motor) {
    const { TABELAS_CLT, calcularINSS, tabelaIRRF, reducaoIRRF } = T;

    const centavos = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
    const positivo = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
    const inteiro = (v, min, max) => Math.min(max, Math.max(min, Math.floor(Number(v) || 0)));

    // IRRF de um rendimento pago à parte (13º, férias): base = rendimento - INSS - dependentes, depois a
    // tabela e a redução da Lei 15.270 (mesma regra da calculadora de 13º). Nunca fica negativo.
    function irrfSeparado(rendimento, inss, dependentes) {
      const base = Math.max(0, rendimento - inss - dependentes * TABELAS_CLT.dependente);
      return centavos(Math.max(0, tabelaIRRF(base) - reducaoIRRF(rendimento)));
    }

    // entrada: { bruto, dependentes, outros (descontos fixos por mês), mesAumento (0 = sem), pctAumento,
    //            mesFerias (0 = sem), abono (vende 10 dias) }
    function planejar(entrada) {
      const bruto = positivo(entrada.bruto);
      const dependentes = inteiro(entrada.dependentes, 0, 20);
      const outros = positivo(entrada.outros);
      const mesAumento = inteiro(entrada.mesAumento, 0, 12);
      const pctAumento = positivo(entrada.pctAumento);
      const mesFerias = inteiro(entrada.mesFerias, 0, 12);
      const abono = !!entrada.abono;

      const salarioDoMes = (mes) => centavos(bruto * (1 + (mesAumento >= 1 && mes >= mesAumento ? pctAumento / 100 : 0)));

      // ----- 13º (1ª parcela em novembro, sem descontos; 2ª em dezembro, com INSS e IRRF do total)
      const bruto13 = salarioDoMes(12);
      const inss13 = centavos(calcularINSS(bruto13));
      const irrf13 = irrfSeparado(bruto13, inss13, dependentes);
      const primeira = centavos(bruto13 / 2);
      const segunda = centavos(bruto13 - inss13 - irrf13 - primeira);
      const decimo = { bruto: bruto13, inss: inss13, irrf: irrf13, primeira, segunda, liquido: centavos(primeira + segunda) };

      // ----- Férias (30 dias, ou 20 com abono pecuniário de 10 dias vendidos)
      let ferias = null;
      if (mesFerias >= 1 && bruto > 0) {
        const sal = salarioDoMes(mesFerias);
        const diasDescanso = abono ? 20 : 30;
        const valor = centavos((sal / 30) * diasDescanso);
        const terco = centavos(valor / 3);
        const tributavel = centavos(valor + terco);
        const inss = centavos(calcularINSS(tributavel));
        const irrf = irrfSeparado(tributavel, inss, dependentes);
        const abonoPec = abono ? centavos((sal / 30) * 10 * (4 / 3)) : 0; // 10 dias + 1/3, isento de INSS/IRRF
        ferias = {
          mes: mesFerias, diasDescanso, valor, terco, tributavel, inss, irrf, abono: abonoPec,
          bruto: centavos(tributavel + abonoPec),
          liquido: centavos(tributavel - inss - irrf + abonoPec),
        };
      }

      // ----- mês a mês
      const meses = [];
      let brutoAno = 0, liquidoAno = 0, baseFgts = 0;
      for (let mes = 1; mes <= 12; mes++) {
        const sal = salarioDoMes(mes);
        // no mês de férias só sobra o salário dos dias NÃO descansados (0 com 30 dias; 10/30 com abono)
        const parteSalario = ferias && mes === mesFerias ? centavos((sal * (30 - ferias.diasDescanso)) / 30) : sal;
        const r = parteSalario > 0 ? motor.calcularSalario({ bruto: parteSalario, dependentes }) : null;
        const salLiquido = r ? r.liquido : 0;

        const extras = [];
        let extraLiquido = 0, extraBruto = 0;
        if (ferias && mes === mesFerias) { extras.push("Férias + 1/3" + (abono ? " + abono" : "")); extraLiquido += ferias.liquido; extraBruto += ferias.bruto; }
        if (mes === 11) { extras.push("13º (1ª parcela)"); extraLiquido += decimo.primeira; extraBruto += decimo.primeira; }
        if (mes === 12) { extras.push("13º (2ª parcela)"); extraLiquido += decimo.segunda; extraBruto += decimo.bruto - decimo.primeira; }

        const total = centavos(salLiquido + extraLiquido - outros);
        meses.push({
          mes, nome: MESES[mes - 1], salarioBruto: sal, parteSalario, salarioLiquido: centavos(salLiquido),
          extras, extraLiquido: centavos(extraLiquido), outros, total,
        });
        brutoAno += parteSalario + extraBruto;
        liquidoAno += total;
        baseFgts += parteSalario;
      }
      baseFgts += (ferias ? ferias.tributavel : 0) + bruto13;
      brutoAno = centavos(brutoAno);
      liquidoAno = centavos(liquidoAno);
      const fgts = centavos(baseFgts * ALIQUOTA_FGTS);

      return {
        entrada: { bruto, dependentes, outros, mesAumento, pctAumento, mesFerias, abono },
        meses, decimo, ferias,
        totais: {
          brutoAno, liquidoAno,
          mediaMensal: centavos(liquidoAno / 12),
          descontosAno: centavos(brutoAno - liquidoAno),
          pctLiquido: brutoAno > 0 ? liquidoAno / brutoAno : 0,
          fgts,
          extrasLiquido: centavos((ferias ? ferias.liquido : 0) + decimo.liquido),
        },
      };
    }

    return { planejar, irrfSeparado, MESES };
  }

  const api = { criar, MESES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  raiz.PlanejadorCalculo = api;
})(typeof window !== "undefined" ? window : globalThis);
