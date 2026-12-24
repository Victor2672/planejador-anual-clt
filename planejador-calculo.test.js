// Teste do planejador anual CLT. Rodar: npm test
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const fonteTabelas = fs.readFileSync(path.join(__dirname, "tabelas-clt.js"), "utf8");
const T = new Function(fonteTabelas + "\nreturn { TABELAS_CLT, calcularINSS, tabelaIRRF, reducaoIRRF };")();
const motor = require("./salario-calculo.js").criar(T);
const { planejar } = require("./planejador-calculo.js").criar(T, motor);

let falhas = 0;
function caso(nome, fn) {
  try { fn(); console.log("ok:", nome); } catch (e) { falhas++; console.log("FALHOU:", nome, "-", e.message); }
}
const perto = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} esperado ${b}, veio ${a}`);
const soma = (v) => v.reduce((a, b) => a + b, 0);

// Réplica INDEPENDENTE da regra do 13º da calculadora /projetos/decimo-terceiro/ (decimo.js):
// base = bruto - INSS (sem desconto simplificado), imposto da tabela menos a redução da Lei 15.270.
function decimoDoSite(bruto) {
  const inss = T.calcularINSS(bruto);
  const irrf = Math.max(0, T.tabelaIRRF(bruto - inss) - T.reducaoIRRF(bruto));
  const primeira = bruto / 2;
  return { inss, irrf, primeira, segunda: bruto - primeira - inss - irrf };
}

caso("estrutura: 12 meses com nome e total anual = soma dos meses", () => {
  const r = planejar({ bruto: 4000 });
  assert.strictEqual(r.meses.length, 12);
  assert.strictEqual(r.meses[0].nome, "Janeiro");
  assert.strictEqual(r.meses[11].nome, "Dezembro");
  perto(r.totais.liquidoAno, soma(r.meses.map((m) => m.total)), 0.011, "soma dos meses");
  perto(r.totais.mediaMensal, r.totais.liquidoAno / 12, 0.006);
});

caso("mês comum = o mesmo líquido da calculadora de Salário Líquido", () => {
  for (const b of [1621, 2500, 4000, 6000, 12000]) {
    for (const d of [0, 2]) {
      const r = planejar({ bruto: b, dependentes: d });
      perto(r.meses[2].salarioLiquido, motor.calcularSalario({ bruto: b, dependentes: d }).liquido, 0.005, `b=${b} d=${d}`);
    }
  }
});

caso("13º bate com a regra da calculadora de 13º do site (0 dependentes, de R$ 1.500 a R$ 20.000)", () => {
  for (let b = 1500; b <= 20000; b += 250) {
    const r = planejar({ bruto: b }).decimo, ref = decimoDoSite(b);
    perto(r.inss, ref.inss, 0.01, `INSS b=${b}`);
    perto(r.irrf, ref.irrf, 0.01, `IRRF b=${b}`);
    perto(r.primeira, ref.primeira, 0.01, `1ª b=${b}`);
    perto(r.segunda, ref.segunda, 0.02, `2ª b=${b}`);
  }
});

caso("13º: 1ª + 2ª + INSS + IRRF = bruto; 1ª em novembro e 2ª em dezembro", () => {
  const r = planejar({ bruto: 6000, dependentes: 1 });
  perto(r.decimo.primeira + r.decimo.segunda + r.decimo.inss + r.decimo.irrf, r.decimo.bruto, 0.011);
  assert.deepStrictEqual(r.meses[10].extras, ["13º (1ª parcela)"]);
  assert.deepStrictEqual(r.meses[11].extras, ["13º (2ª parcela)"]);
  perto(r.meses[10].extraLiquido, r.decimo.primeira, 0.005);
  perto(r.meses[11].extraLiquido, r.decimo.segunda, 0.005);
});

caso("férias de 30 dias: mês sem salário, férias + 1/3, INSS pela tabela e IRRF separado", () => {
  const r = planejar({ bruto: 3000, mesFerias: 7 });
  const f = r.ferias;
  assert.strictEqual(f.diasDescanso, 30);
  assert.strictEqual(f.valor, 3000);
  assert.strictEqual(f.terco, 1000);
  assert.strictEqual(f.tributavel, 4000);
  perto(f.inss, T.calcularINSS(4000), 0.01);              // mesma conta da calculadora de férias
  perto(f.liquido, f.tributavel - f.inss - f.irrf, 0.011);
  assert.strictEqual(r.meses[6].parteSalario, 0);
  assert.strictEqual(r.meses[6].salarioLiquido, 0);
  assert.deepStrictEqual(r.meses[6].extras, ["Férias + 1/3"]);
  perto(r.meses[6].total, f.liquido, 0.011);
});

caso("férias com abono: 20 dias de descanso, 10 vendidos (com 1/3) e isentos de INSS/IRRF", () => {
  const r = planejar({ bruto: 3000, mesFerias: 7, abono: true });
  const f = r.ferias;
  assert.strictEqual(f.diasDescanso, 20);
  assert.strictEqual(f.valor, 2000);
  perto(f.terco, 666.67, 0.01);
  perto(f.abono, 3000 / 30 * 10 * (4 / 3), 0.01);          // 10 dias + 1/3
  perto(f.inss, T.calcularINSS(f.tributavel), 0.01);        // o abono NÃO entra na base
  perto(f.liquido, f.tributavel - f.inss - f.irrf + f.abono, 0.011);
  assert.strictEqual(r.meses[6].parteSalario, 1000);        // sobram 10 dias trabalhados no mês
  assert.ok(r.meses[6].salarioLiquido > 0);
});

caso("sem férias: nenhum mês tem férias e o total é 12 salários + 13º", () => {
  const r = planejar({ bruto: 3000 });
  assert.strictEqual(r.ferias, null);
  const mensal = motor.calcularSalario({ bruto: 3000 }).liquido;
  perto(r.totais.liquidoAno, 12 * mensal + r.decimo.liquido, 0.02);
});

caso("aumento a partir do mês escolhido; 13º usa o salário de dezembro", () => {
  const r = planejar({ bruto: 4000, mesAumento: 7, pctAumento: 10 });
  assert.strictEqual(r.meses[5].salarioBruto, 4000);
  assert.strictEqual(r.meses[6].salarioBruto, 4400);
  assert.strictEqual(r.meses[11].salarioBruto, 4400);
  assert.strictEqual(r.decimo.bruto, 4400);
  assert.ok(planejar({ bruto: 4000, mesAumento: 1, pctAumento: 10 }).totais.liquidoAno > r.totais.liquidoAno);
  assert.strictEqual(planejar({ bruto: 4000, mesAumento: 0, pctAumento: 10 }).meses[0].salarioBruto, 4000); // 0 = sem aumento
  assert.strictEqual(planejar({ bruto: 4000, mesAumento: 7, pctAumento: 0 }).meses[11].salarioBruto, 4000);
});

caso("FGTS = 8% de salários pagos + férias com 1/3 + 13º (sem o abono)", () => {
  const r = planejar({ bruto: 3000, mesFerias: 7, abono: true });
  const base = soma(r.meses.map((m) => m.parteSalario)) + r.ferias.tributavel + r.decimo.bruto;
  perto(r.totais.fgts, base * 0.08, 0.02);
  const semFerias = planejar({ bruto: 3000 });
  perto(semFerias.totais.fgts, (12 * 3000 + 3000) * 0.08, 0.01);
});

caso("descontos fixos mensais reduzem o ano em 12x o valor", () => {
  const a = planejar({ bruto: 4000, mesFerias: 3 }), b = planejar({ bruto: 4000, mesFerias: 3, outros: 150 });
  perto(a.totais.liquidoAno - b.totais.liquidoAno, 1800, 0.02);
});

caso("bruto do ano = salários + férias + 13º, e descontos fecham a conta", () => {
  const r = planejar({ bruto: 5000, dependentes: 1, mesFerias: 12, abono: true, mesAumento: 4, pctAumento: 5 });
  const esperado = soma(r.meses.map((m) => m.parteSalario)) + r.ferias.bruto + r.decimo.bruto;
  perto(r.totais.brutoAno, esperado, 0.02);
  perto(r.totais.descontosAno, r.totais.brutoAno - r.totais.liquidoAno, 0.011);
  assert.ok(r.totais.pctLiquido > 0.7 && r.totais.pctLiquido < 1);
});

caso("férias em dezembro convivem com a 2ª parcela do 13º no mesmo mês", () => {
  const r = planejar({ bruto: 3000, mesFerias: 12 });
  assert.deepStrictEqual(r.meses[11].extras, ["Férias + 1/3", "13º (2ª parcela)"]);
  perto(r.meses[11].extraLiquido, r.ferias.liquido + r.decimo.segunda, 0.011);
});

caso("mais dependentes nunca diminuem o líquido; salário maior sempre aumenta", () => {
  const base = planejar({ bruto: 7000 }).totais.liquidoAno;
  assert.ok(planejar({ bruto: 7000, dependentes: 2 }).totais.liquidoAno >= base);
  let anterior = 0;
  for (const b of [1621, 2500, 4000, 6000, 9000, 15000]) {
    const l = planejar({ bruto: b, mesFerias: 6 }).totais.liquidoAno;
    assert.ok(l > anterior, `b=${b}`);
    anterior = l;
  }
});

caso("entradas inválidas viram zero, sem NaN", () => {
  for (const ruim of [{}, { bruto: NaN }, { bruto: -500 }, { bruto: "abc" }, { bruto: 0, mesFerias: 5, outros: 100 }]) {
    const r = planejar(ruim);
    const nums = [r.totais.liquidoAno, r.totais.brutoAno, r.totais.fgts, r.totais.mediaMensal, r.totais.pctLiquido, r.decimo.segunda];
    nums.forEach((n) => assert.ok(Number.isFinite(n), JSON.stringify(ruim)));
    assert.strictEqual(r.totais.brutoAno, 0);
    assert.strictEqual(r.ferias, null);
  }
});

caso("limites: mês fora de 1-12 é ajustado e dependentes têm teto", () => {
  assert.strictEqual(planejar({ bruto: 3000, mesFerias: 15 }).ferias.mes, 12);
  assert.strictEqual(planejar({ bruto: 3000, mesFerias: -3 }).ferias, null);
  assert.strictEqual(planejar({ bruto: 3000, dependentes: 99 }).entrada.dependentes, 20);
  assert.strictEqual(planejar({ bruto: 3000, dependentes: -2 }).entrada.dependentes, 0);
  assert.strictEqual(planejar({ bruto: 3000, mesAumento: 20, pctAumento: 10 }).meses[11].salarioBruto, 3300);
});

caso("nada passa de 2 casas decimais", () => {
  const r = planejar({ bruto: 3333.33, dependentes: 1, mesFerias: 8, abono: true, mesAumento: 3, pctAumento: 7.5, outros: 123.45 });
  const casas = (v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6;
  r.meses.forEach((m) => { assert.ok(casas(m.total), "total " + m.total); assert.ok(casas(m.salarioLiquido), "liq " + m.salarioLiquido); });
  [r.decimo.primeira, r.decimo.segunda, r.ferias.liquido, r.totais.liquidoAno, r.totais.fgts].forEach((v) => assert.ok(casas(v), String(v)));
});

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTUDO OK");
process.exit(falhas ? 1 : 0);
