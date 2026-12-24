// Leitura e formatação de números no padrão brasileiro. Sem DOM e sem rede: testável em Node.
(function (raiz) {
  "use strict";

  // Aceita "1.234,56", "1234,56", "1234.56", "1.234.567" e "R$ 1.234,56". Devolve NaN se não for número.
  function lerNumero(texto) {
    if (typeof texto === "number") return texto;
    let s = String(texto == null ? "" : texto).replace(/[R$\s]/g, "");
    if (!s) return NaN;
    if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
    else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, ""); // 1.234.567
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  const brl = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const pct = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";

  const api = { lerNumero, brl, pct };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  raiz.NumerosBR = api;
})(typeof window !== "undefined" ? window : globalThis);
