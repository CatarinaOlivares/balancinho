import assert from "node:assert/strict";
import { test } from "node:test";
import { avaliar, escalaAcoes, lerPregao } from "../scripts/cotacoes.mjs";

const linha = (data, cod, preco, fator = 1, mercado = "010") => {
  const c = Array(245).fill(" ");
  const por = (i, s) => [...s].forEach((x, k) => (c[i + k] = x));
  por(0, "01"); por(2, data); por(10, "02"); por(12, cod); por(24, mercado);
  por(108, String(Math.round(preco * 100)).padStart(13, "0"));
  por(170, "100000".padStart(18, "0")); por(210, String(fator).padStart(7, "0"));
  return c.join("");
};

test("lê o último fechamento, só do mercado à vista", () => {
  const m = lerPregao([linha("20261222", "AAAA3", 10), linha("20261223", "AAAA3", 11), linha("20261223", "BBBB3", 50, 10), linha("20261223", "AAAA3F", 9, 1, "020")].join("\n"));
  assert.deepEqual(m.get("AAAA3"), { data: "2026-12-23", volume: 2000, preco: 11, isin: m.get("AAAA3").isin });
  assert.equal(m.get("BBBB3").preco, 5);
  assert.equal(m.has("AAAA3F"), false);
});

test("detecta ações informadas em milhares", () => {
  assert.equal(escalaAcoes({ acoes: 1000, lucroMil: 500, lucroPorAcao: 0.5 }), 1000);
  assert.equal(escalaAcoes({ acoes: 1e6, lucroMil: 500, lucroPorAcao: 0.5 }), 1);
  assert.equal(escalaAcoes({ acoes: 1000, valorBruto: 10000, patrimonioMil: 5000 }), 1000);
  assert.equal(escalaAcoes({ acoes: 1000, valorBruto: 10000, patrimonioMil: -1 }), null);
});

test("valor de mercado soma ON e PN; prejuízo não gera P/L; BDR só tem preço", () => {
  const cotacoes = new Map([["AAAA3", { preco: 10, data: "2026-12-23", volume: 1 }], ["AAAA4", { preco: 20, data: "2026-12-23", volume: 9 }], ["BBBB32", { preco: 5, data: "2026-12-23", volume: 1 }]]);
  const base = { cotacoes, acoes: { on: 1000, pn: 500 }, lucroMil: 1.5, lucroPorAcao: 1, lucro12: 2, patrimonioMil: 10 };
  const r = avaliar({ ...base, tickers: ["AAAA4"] });
  assert.equal(r.principal, "AAAA4");
  assert.equal(r.valorMercado, 20);
  assert.equal(r.precoLucro, 10);
  assert.equal(r.precoVp, 2);
  assert.equal(avaliar({ ...base, tickers: ["AAAA4"], lucro12: -2 }).precoLucro, null);
  assert.equal(avaliar({ ...base, tickers: ["BBBB32"] }).valorMercado, null);
});
