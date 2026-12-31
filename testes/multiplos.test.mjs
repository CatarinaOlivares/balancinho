import assert from "node:assert/strict";
import { test } from "node:test";
import { multiplosPorAno } from "../scripts/multiplos.mjs";
import { concluirMultiplo, faixaMultiplo, multiploNoTempo } from "../site/leitura.js";

// Ações em milhares, como informam vários bancos; valores do balanço em milhares de reais.
const datas = ["2019-12-31", "2020-12-31", "2021-12-31", "2022-12-31"];
const anual = { datas, valores: { lucro: [100e3, 100e3, 200e3, -50e3], plControl: [1e6, 1e6, 1e6, 2e6] } };
const acoes = new Map([["2020-12-31", { on: 60000, pn: 40000 }], ["2021-12-31", { on: 120000, pn: 80000 }], ["2022-12-31", { on: 120000, pn: 80000 }]]);
const pregao = (data, on, pn) => ({ data, precos: { AZUL3: on, AZUL4: pn, VERD3: 99 }, marcados: [] });
const fechamentos = [pregao("2019-12-30", 9, 9), pregao("2020-12-30", 10, 10), pregao("2021-12-23", 1, 1), pregao("2021-12-30", 5, 7.5), pregao("2022-12-29", 10, 10), pregao("2023-01-02", 50, 50)];

test("múltiplos usam preço, ações e balanço do mesmo fim de ano", () => {
  assert.deepEqual(multiplosPorAno({ ticker: "AZUL4", anual, acoes, fechamentos }), [
    { balanco: "2020-12-31", pregao: "2020-12-30", precoLucro: 10, precoVp: 1 },
    { balanco: "2021-12-31", pregao: "2021-12-30", precoLucro: 6, precoVp: 1.2 }, // 120 mi x R$ 5 + 80 mi x R$ 7,50
    { balanco: "2022-12-31", pregao: "2022-12-29", precoLucro: null, precoVp: 1 }, // prejuízo: não existe P/L
  ]);
});

test("ano sem preço ou sem ações fica null; com menos de 3 anos não há série", () => {
  const buraco = multiplosPorAno({ ticker: "AZUL4", anual: { datas: [...datas, "2023-12-31"], valores: { lucro: [1, 1e5, 1e5, 1e5, 1e5], plControl: [1, 1e6, 1e6, 1e6, 1e6] } },
    acoes: new Map([...acoes, ["2023-12-31", { on: 120000, pn: 80000 }]]), fechamentos: [...fechamentos.filter((f) => f.data.slice(0, 4) !== "2021"), pregao("2023-12-28", 10, 10)] });
  assert.deepEqual(buraco.map((x) => x.precoVp), [1, null, 2, 2]);
  assert.equal(multiplosPorAno({ ticker: "AZUL4", anual, acoes, fechamentos: fechamentos.slice(0, 4) }), null);
  assert.equal(multiplosPorAno({ ticker: "AZUL4", anual, acoes: undefined, fechamentos }), null);
  assert.equal(multiplosPorAno({ ticker: "AZUL4", anual: null, acoes, fechamentos }), null);
});

test("balanço que já traz as ações desdobradas depois dele usa o preço na mesma base", () => {
  const eventos = [{ ex: "2023-03-10", fator: 10 }];
  const com = (on, pn) => multiplosPorAno({ ticker: "AZUL4", anual, fechamentos, eventos, acoes: new Map([...acoes, ["2022-12-31", { on, pn }]]) }).at(-1).precoVp;
  assert.equal(com(1200000, 800000), 1); // informou 10 vezes mais ações: o preço de dezembro é dividido por 10
  assert.equal(com(120000, 80000), 1); // informou as ações de dezembro: nada muda
});

test("com duas classes de preferencial, vale a mais negociada; sem saber qual é, não há múltiplo", () => {
  const troca = (raiz) => fechamentos.map((f) => ({ ...f, precos: { [raiz + 3]: f.precos.AZUL3, [raiz + 5]: 900, [raiz + 6]: f.precos.AZUL4 } }));
  const serie = (raiz, ticker) => multiplosPorAno({ ticker, anual, acoes, fechamentos: troca(raiz) });
  assert.deepEqual(serie("CPLE", "CPLE3").map((x) => x.precoVp), [1, 1.2, 1]);
  assert.equal(serie("AZUL", "AZUL3"), null);
});

const c = (valores, atual) => ({ precoLucro: atual, multiplos: valores.map((v, i) => ({ balanco: `${2020 + i}-12-31`, precoLucro: v })) });
const frase = (valores, atual) => concluirMultiplo("P/L", multiploNoTempo(c(valores, atual), "precoLucro"));

test("série do site: últimos 6 anos mais o atual; some sem o atual ou com poucos anos", () => {
  assert.deepEqual(multiploNoTempo(c([1, 2, 3, 4, 5, 6, 7], 8), "precoLucro"), { rotulos: ["2021", "2022", "2023", "2024", "2025", "2026", "Atual"], valores: [2, 3, 4, 5, 6, 7, 8] });
  assert.equal(multiploNoTempo(c([1, 2, 3], null), "precoLucro"), null);
  assert.equal(multiploNoTempo(c([1, null, 3], 4), "precoLucro"), null);
  assert.equal(multiploNoTempo({ precoLucro: 4, multiplos: null }, "precoLucro"), null);
  assert.equal(multiploNoTempo(null, "precoLucro"), null);
});

test("a conclusão descreve a posição, sem recomendar nem julgar", () => {
  const frases = [frase([1, 2, 3], 4), frase([5, 6, 7], 4), frase([1, 2, 9], 4), frase([1, 8, 9], 4), frase([4, 4, 4], 4), frase([null, 1, 2, 9], 4)];
  assert.deepEqual(frases, [
    "P/L atual de 4,00, acima de todos os 3 fins de ano desde 2020",
    "P/L atual de 4,00, abaixo de todos os 3 fins de ano desde 2020",
    "P/L atual de 4,00, acima de 2 dos 3 fins de ano desde 2020",
    "P/L atual de 4,00, abaixo de 2 dos 3 fins de ano desde 2020",
    "P/L atual de 4,00, igual aos 3 fins de ano desde 2020",
    "P/L atual de 4,00, acima de 2 dos 3 fins de ano com dado desde 2021",
  ]);
  assert.doesNotMatch(frases.join(" "), /barat|car[ao]\b|melhor|pior|compr|vend/i);
});

test("faixa histórica: limites dos fins de ano, sem o valor atual", () => {
  const f = faixaMultiplo(c([10.29, 6.51, 7.5, 8.03, 6.67, 11.2], 8.34), "precoLucro");
  assert.deepEqual([f.min, f.max, f.atual], [6.51, 11.2, 8.34]);
  assert.match(f.frase, /^De 6,51 a 11,20 nos fins de ano desde 20\d\d$/);
  assert.match(faixaMultiplo(c([null, 6, 7, 8], 9), "precoLucro").frase, /com dado desde/);
  assert.equal(faixaMultiplo(c([6, 7], 8), "precoLucro"), null, "menos de 3 anos não faz faixa");
});
