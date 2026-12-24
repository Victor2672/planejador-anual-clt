// Planejador de renda anual CLT: interface. 100% no navegador, sem login, sem IA e sem enviar o que a pessoa digita.
// A conta fica em planejador-calculo.js (puro, testado em Node); as tabelas oficiais em tabelas-clt.js e o salário
// mensal em salario-calculo.js. Tudo entra na página por textContent (nunca HTML).
(function () {
  "use strict";

  const { lerNumero, brl, pct } = window.NumerosBR;
  const motor = window.SalarioCalculo.criar({ TABELAS_CLT, calcularINSS, tabelaIRRF, reducaoIRRF });
  const planejador = window.PlanejadorCalculo.criar({ TABELAS_CLT, calcularINSS, tabelaIRRF, reducaoIRRF }, motor);

  const $ = (id) => document.getElementById(id);
  const el = (tag, classe, texto) => {
    const n = document.createElement(tag);
    if (classe) n.className = classe;
    if (texto !== undefined) n.textContent = texto;
    return n;
  };
  const pct1 = (fracao) => pct(fracao * 100);

  function textoParaCompartilhar(r) {
    // Só porcentagens e a estrutura do ano: nunca valores em reais.
    const bolso = Math.round(r.totais.pctLiquido * 100);
    return `Planejei meu ano de CLT: de tudo que a empresa paga no ano (salário, férias e 13º), cerca de ${bolso}% chega no bolso. ` +
      "O resto vai para INSS e imposto de renda. Faça o seu no Planejador de renda anual: https://victorsa.com.br/projetos/planejador-anual-clt/";
  }

  function linha(rotulo, valor) {
    const li = el("li", "cc-linha");
    li.appendChild(el("span", "", rotulo));
    li.appendChild(el("strong", "", valor));
    return li;
  }

  function desenhar(r) {
    $("paTotalLiquido").textContent = brl(r.totais.liquidoAno);
    $("paMedia").textContent = brl(r.totais.mediaMensal);
    $("paPct").textContent = pct1(r.totais.pctLiquido);
    $("paFgts").textContent = brl(r.totais.fgts);

    // tabela mês a mês
    const corpo = $("paTabelaCorpo");
    corpo.textContent = "";
    r.meses.forEach((m) => {
      const tr = el("tr", m.extras.length ? "pa-destaque" : "");
      tr.appendChild(el("th", "", m.nome));
      tr.appendChild(el("td", "", brl(m.salarioLiquido)));
      tr.appendChild(el("td", "", m.extras.length ? `${brl(m.extraLiquido)} (${m.extras.join(" + ")})` : "—"));
      tr.appendChild(el("td", "pa-total", brl(m.total)));
      corpo.appendChild(tr);
    });

    // detalhes de férias e 13º
    const dF = $("paFeriasDetalhe");
    dF.textContent = "";
    if (r.ferias) {
      const nome = r.meses[r.ferias.mes - 1].nome;
      dF.appendChild(linha(`Férias em ${nome}: ${r.ferias.diasDescanso} dias + 1/3`, brl(r.ferias.tributavel)));
      if (r.ferias.abono > 0) dF.appendChild(linha("Abono pecuniário (10 dias vendidos + 1/3, sem INSS/IRRF)", brl(r.ferias.abono)));
      dF.appendChild(linha("INSS das férias", "− " + brl(r.ferias.inss)));
      dF.appendChild(linha("IRRF das férias", "− " + brl(r.ferias.irrf)));
      dF.appendChild(linha("Líquido das férias", brl(r.ferias.liquido)));
    } else {
      dF.appendChild(el("li", "cc-nota", "Você não escolheu um mês de férias."));
    }

    const dD = $("paDecimoDetalhe");
    dD.textContent = "";
    dD.appendChild(linha("13º bruto (salário de dezembro)", brl(r.decimo.bruto)));
    dD.appendChild(linha("1ª parcela (novembro, sem descontos)", brl(r.decimo.primeira)));
    dD.appendChild(linha("INSS do 13º", "− " + brl(r.decimo.inss)));
    dD.appendChild(linha("IRRF do 13º", "− " + brl(r.decimo.irrf)));
    dD.appendChild(linha("2ª parcela (dezembro)", brl(r.decimo.segunda)));

    $("paExtras").textContent = brl(r.totais.extrasLiquido);
  }

  function wire() {
    const calcularBtn = $("paCalcular");
    if (!calcularBtn) return;
    const aviso = $("avisoCalc");
    const bloco = $("paResultado");
    const mostrarAviso = (t) => { aviso.textContent = t; aviso.hidden = !t; };
    let ultimo = null;

    function ler() {
      return {
        bruto: lerNumero($("paBruto").value),
        dependentes: lerNumero($("paDependentes").value) || 0,
        outros: lerNumero($("paOutros").value) || 0,
        mesAumento: Number($("paMesAumento").value) || 0,
        pctAumento: lerNumero($("paPctAumento").value) || 0,
        mesFerias: Number($("paMesFerias").value) || 0,
        abono: $("paAbono").checked,
      };
    }

    function calcular() {
      mostrarAviso("");
      const entrada = ler();
      if (!Number.isFinite(entrada.bruto) || entrada.bruto <= 0) {
        bloco.hidden = true;
        ultimo = null;
        mostrarAviso("Informe o salário bruto mensal (o valor do contrato, antes dos descontos).");
        return;
      }
      if (entrada.bruto > 1000000) {
        bloco.hidden = true;
        ultimo = null;
        mostrarAviso("Esse valor parece alto demais para um salário mensal. Confira se não há um zero a mais.");
        return;
      }
      if (entrada.mesAumento > 0 && !(entrada.pctAumento > 0)) {
        mostrarAviso("Você escolheu um mês de aumento, mas não informou a porcentagem: calculei sem aumento.");
      }
      ultimo = planejador.planejar(entrada);
      bloco.hidden = false;
      desenhar(ultimo);
    }

    calcularBtn.addEventListener("click", calcular);
    document.querySelectorAll("#paForm input, #paForm select").forEach((campo) => {
      campo.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); calcular(); } });
    });

    // exemplo: "bruto|dependentes|mesFerias|mesAumento|pctAumento"
    document.querySelectorAll("[data-exemplo]").forEach((b) => {
      b.addEventListener("click", () => {
        const [bruto, dep, ferias, mesAum, pctAum] = b.dataset.exemplo.split("|");
        $("paBruto").value = bruto; $("paDependentes").value = dep; $("paMesFerias").value = ferias;
        $("paMesAumento").value = mesAum; $("paPctAumento").value = pctAum; $("paOutros").value = ""; $("paAbono").checked = false;
        calcular();
      });
    });

    $("paCompartilhar").addEventListener("click", async () => {
      if (!ultimo) return;
      const texto = textoParaCompartilhar(ultimo);
      const botao = $("paCompartilhar");
      try {
        if (navigator.share) { await navigator.share({ text: texto }); return; }
        await navigator.clipboard.writeText(texto);
        botao.textContent = "Texto copiado!";
        setTimeout(() => { botao.textContent = "Compartilhar resultado"; }, 1800);
      } catch (e) {
        if (e && e.name === "AbortError") return;
        mostrarAviso("Não consegui compartilhar. Copie o resultado manualmente.");
      }
    });
  }

  document.addEventListener("DOMContentLoaded", wire);
})();
