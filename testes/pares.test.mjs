import assert from "node:assert/strict";
import { test } from "node:test";
import { compararPares } from "../scripts/pares.mjs";
import { DUPLAS_PARES, posicaoEntrePares, respostaPares, resumoDupla } from "../site/leitura.js";
import { multiplo, pct } from "../site/formato.js";

const grupo = { titulo: "Comparação entre bancos", membros: "bancos", empresas: [["1", "Azul"], ["2", "Verde"], ["3", "Rosa"]] };
const empresa = (ticker, datas, roe, cotacao = {}) => ({ tickers: [ticker], trimestral: { datas, razoes: { roe } },
  cotacao: cotacao && { principal: ticker, data: "2026-12-23", precoLucro: 8, precoVp: 1, dividendos: { rendimento: 0.05 }, ...cotacao } });
const T = ["2026-03-31", "2026-06-30", "2026-09-30"];

test("balanço atrasado: compara todos no último trimestre em comum", () => {
  const r = compararPares(grupo, new Map([["1", empresa("AZUL4", T, [0.1, 0.2, 0.3])], ["2", empresa("VERD3", T, [0.1, 0.15, 0.3])], ["3", empresa("ROSA3", T.slice(0, 2), [0.1, 0.12])]]));
  assert.deepEqual(r.medidas.roe, { data: "2026-06-30", valores: [0.2, 0.15, 0.12] });
  assert.equal(r.empresas[2].balanco, "2026-06-30");
});

test("dado ausente fica null; medida de uma empresa só e grupo de uma empresa somem", () => {
  const r = compararPares(grupo, new Map([["1", empresa("AZUL4", T, [null, null, 0.3])], ["2", empresa("VERD3", T, [null, null, 0.2], { precoLucro: null, dividendos: null })], ["3", empresa("ROSA3", T, [null, null, null], null)]]));
  assert.deepEqual(r.medidas.roe.valores, [0.3, 0.2, null]);
  assert.deepEqual(r.medidas.precoVp.valores, [1, 1, null]);
  for (const m of ["precoLucro", "dividendYield", "basileia", "inadimplencia"]) assert.equal(r.medidas[m], undefined, m);
  assert.equal(r.empresas[2].ticker, "ROSA3");
  assert.equal(r.precoEm, "2026-12-23");
  assert.equal(compararPares(grupo, new Map([["1", empresa("AZUL4", T, [0, 0, 0.3])]])), null);
});

test("elétricas: dívida ÷ EBITDA e margem de 12 meses; as medidas de banco somem", () => {
  const eletrica = (ticker, divida, ebitda12, receita12) => {
    const e = empresa(ticker, T, [0.1, 0.1, 0.1]);
    e.trimestral.razoes.dividaEbitda = [null, null, divida];
    e.trimestral.valores = { ebitda12: [null, null, ebitda12], receita12: [null, null, receita12] };
    return e;
  };
  const r = compararPares({ ...grupo, nota: "Aviso" }, new Map([["1", eletrica("AZUL4", 2, 30, 100)], ["2", eletrica("VERD3", 3, 50, 0)], ["3", eletrica("ROSA3", -1, 20, 80)]]));
  assert.deepEqual(r.medidas.dividaEbitda, { data: "2026-09-30", valores: [2, 3, -1] });
  assert.deepEqual(r.medidas.margemEbitda, { data: "2026-09-30", valores: [0.3, null, 0.25] });
  assert.equal(r.nota, "Aviso");
  for (const m of ["basileia", "inadimplencia"]) assert.equal(r.medidas[m], undefined, m);
});

test("posição entre os pares, com empate pelo valor da tela", () => {
  const v = [0.3, 0.2, 0.1, null];
  assert.deepEqual(v.map((_, i) => posicaoEntrePares(v, i, "o", pct)), ["o maior", "o 2º maior", "o menor", null]);
  assert.equal(posicaoEntrePares(v, 1, "a", pct), "a 2ª maior");
  assert.equal(posicaoEntrePares([0.3001, 0.3002, 0.1], 0, "o", pct), "o maior, com empate");
  assert.equal(posicaoEntrePares([1, 1], 0, "o", multiplo), "igual aos demais");
});

test("a resposta diz a posição, sem recomendar nem julgar", () => {
  const pares = compararPares(grupo, new Map([["1", empresa("AZUL4", T, [0.1, 0.2, 0.3], { precoVp: 2 })], ["2", empresa("VERD3", T, [0.1, 0.15, 0.2])], ["3", empresa("ROSA3", T, [0.1, 0.12, 0.1], { precoVp: 0.5 })]]));
  assert.equal(respostaPares(pares, "1"), "Entre 3 bancos, Azul tem ROE de 30,0%, o maior, e P/VP de 2,00, o maior.");
  pares.medidas.precoVp.valores[0] = null;
  assert.equal(respostaPares(pares, "2"), "Entre 3 bancos, Verde tem ROE de 20,0%, o 2º maior, e P/VP de 1,00, o maior dos 2 com dado.");
  assert.equal(resumoDupla(pares, "2", DUPLAS_PARES[0].medidas), "ROE de 20,0%, o 2º maior · P/VP de 1,00, o maior dos 2 com dado");
  assert.equal(resumoDupla(pares, "1", DUPLAS_PARES[0].medidas), "ROE de 30,0%, o maior", "medida sem dado fica de fora");
  const textos = [respostaPares(pares, "3"), resumoDupla(pares, "3", DUPLAS_PARES[1].medidas), ...DUPLAS_PARES.flatMap((d) => [d.titulo, d.como])].join(" ");
  assert.doesNotMatch(textos, /melhor|pior|compr[ae]|vend[ae]|barat|car[ao]\b|recomend/i);
});
