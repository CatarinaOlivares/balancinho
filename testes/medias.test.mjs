import assert from "node:assert/strict";
import { test } from "node:test";
import { mediaAnual, mediaRoe, numeros, precoLucroMedio, respostaRegularidade } from "../site/leitura.js";

const anos = (n, fim = 2025) => Array.from({ length: n }, (_, i) => `${fim - n + 1 + i}-12-31`);
const anual = (lucro, proventos = lucro.map(() => null), roe = lucro.map(() => 0.1)) => ({ datas: anos(lucro.length), valores: { lucro, proventos }, razoes: { roe } });

test("média usa só os últimos anos fechados e some se faltar um", () => {
  const a = anual([9, 1, 2, 3]);
  assert.deepEqual(mediaAnual(a, a.valores.lucro, 3), { valor: 2, anos: "2023 a 2025" });
  assert.equal(mediaAnual(a, [9, 1, null, 3], 3), null);
  assert.equal(mediaAnual(a, a.valores.lucro, 5), null);
  assert.equal(mediaAnual({ datas: ["2020-12-31", "2024-12-31", "2025-12-31"] }, [1, 2, 3], 3), null, "anos não seguidos");
  assert.equal(mediaAnual(null, undefined, 3), null);
});

test("média do ROE some quando o patrimônio quase zero distorce um ano", () => {
  const L = [1, 1, 1, 1, 1];
  assert.equal(mediaRoe(anual(L, L, [0.1, 0.1, 0.1, 0.1, 0.6])).anos, "2021 a 2025");
  for (const x of [1.5, -30]) assert.equal(mediaRoe(anual(L, L, [0.1, x, 0.1, 0.1, 0.1])), null);
  assert.equal(mediaRoe(null), null);
});

test("P/L sobre o lucro médio de 3 anos; sem média positiva, não existe", () => {
  const e = (lucro, valorMercado = 600) => ({ anual: anual(lucro), cotacao: { valorMercado } });
  assert.deepEqual(precoLucroMedio(e([100, 10, 20, 30])), { valor: 30, anos: "2023 a 2025" });
  assert.equal(precoLucroMedio(e([10, -20, 30])).valor, 90, "um prejuízo no meio não impede a média");
  assert.equal(precoLucroMedio(e([10, -90, 30])), null);
  assert.equal(precoLucroMedio(e([10, 20, 30], null)), null);
  assert.equal(precoLucroMedio({ anual: null, cotacao: { valorMercado: 1 } }), null);
  assert.equal(precoLucroMedio({ anual: anual([1, 2, 3]), cotacao: null }), null);
});

test("regularidade: lucro e proventos, sem tratar dado ausente como falta de pagamento", () => {
  const f = (lucro, proventos) => respostaRegularidade(anual(lucro, proventos));
  const L = [1, 1, 1, 1, 1];
  assert.equal(f([9, ...L, ...L], [0, ...L, ...L]), "Teve lucro em todos os 10 anos, de 2016 a 2025. Pagou proventos em todos os 10.");
  assert.equal(f([1, -1, 1, 0, 1], [1, 0, 1, 1, 1]), "Teve lucro em 3 dos 5 anos, de 2021 a 2025. Pagou proventos em 4 dos 5.");
  assert.equal(f([-1, -1, -1, -1, -1], [0, 0, 0, 0, 0]), "Não teve lucro em nenhum dos 5 anos, de 2021 a 2025. Não pagou proventos em nenhum dos 5.");
  assert.equal(f(L, [1, 1, 1, null, null]), "Teve lucro em todos os 5 anos, de 2021 a 2025. Pagou proventos em todos os 3 anos em que o balanço detalha esse valor.");
  assert.equal(f(L, [1, 0, 1, null, null]), "Teve lucro em todos os 5 anos, de 2021 a 2025. Pagou proventos em 2 dos 3 anos em que o balanço detalha esse valor.");
  assert.equal(f(L, [null, null, null, null, 1]), "Teve lucro em todos os 5 anos, de 2021 a 2025. Pagou proventos no único ano em que o balanço detalha esse valor.");
  assert.equal(f(L), "Teve lucro em todos os 5 anos, de 2021 a 2025.");
  assert.equal(f([1, 1, 1, 1]), null, "menos de 5 anos");
  assert.equal(f([1, null, 1, 1, 1]), null);
  assert.equal(respostaRegularidade(null), null);
});

test("nos bancos, o ROE abre os números e traz a média de 5 anos", () => {
  const d = { tipo: "banco", datas: ["2026-09-30"], valores: { lucro: [10], plControl: [100], perdasCredito: [1] }, razoes: { roe: [0.2] } };
  const [primeiro, segundo] = numeros(d, anual([1, 1, 1, 1, 1], undefined, [0.1, 0.1, 0.2, 0.2, 0.15]));
  assert.equal(primeiro[0], "ROE (12 meses)");
  assert.equal(primeiro[3], "Para cada R$ 100 dos sócios, gerou R$ 20,00 em um ano. Média de 2021 a 2025: 15,0%.");
  assert.equal(segundo[0], "Lucro líquido");
  assert.doesNotMatch(numeros(d)[0][3], /Média/);
});
