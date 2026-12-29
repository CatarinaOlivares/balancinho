import assert from "node:assert/strict";
import { test } from "node:test";
import { buscar, identificar, termosDeBusca } from "../site/nomes.js";

// Em ordem de receita, como no índice.
const lista = [
  ["9512", ["PETR3", "PETR4"], "PETROLEO BRASILEIRO S.A. PETROBRAS", "Petróleo e Gás"],
  ["19348", ["ITUB3", "ITUB4"], "ITAU UNIBANCO HOLDING S.A.", "Bancos"],
  ["1023", ["BBAS3"], "BCO BRASIL S.A.", "Bancos"],
  ["906", ["BBDC3", "BBDC4"], "BCO BRADESCO S.A.", "Bancos"],
  ["20532", ["SANB11"], "BCO SANTANDER (BRASIL) S.A.", "Bancos"],
  ["7617", ["ITSA4"], "ITAÚSA S.A.", "Holding"],
  ["1171", ["BPAR3"], "BCO ESTADO DO PARA S.A.", "Bancos"],
].map(([id, tickers, nome, setor]) => identificar({ id, tickers, nome, setor }));
const achar = (q) => buscar(lista, q).map((e) => e.tickers[0]);

test("nome conhecido na tela, com a razão social guardada", () => {
  assert.equal(lista[2].nome, "Banco do Brasil");
  assert.equal(lista[2].razaoSocial, "BCO BRASIL S.A.");
  assert.equal(lista[0].nome, "PETROLEO BRASILEIRO S.A. PETROBRAS");
  assert.equal(lista[0].razaoSocial, undefined);
});

test("'banco' acha todos os bancos, na ordem recebida", () => {
  assert.deepEqual(achar("banco"), ["ITUB3", "BBAS3", "BBDC3", "SANB11", "BPAR3"]);
  assert.deepEqual(achar("Bancos"), achar("banco"));
});

test("acha pelo nome conhecido, pela razão social, pelo código e sem acento", () => {
  for (const [q, t] of [["banco do brasil", "BBAS3"], ["Banco Brasil", "BBAS3"], ["bco brasil", "BBAS3"], ["BB", "BBAS3"], ["banco bradesco", "BBDC3"], ["bradesco", "BBDC3"],
    ["banco itaú", "ITUB3"], ["itau", "ITUB3"], ["banco santander", "SANB11"], ["banpara", "BPAR3"], ["petr4", "PETR3"], ["petrobras", "PETR3"], ["  petro ", "PETR3"]]) assert.equal(achar(q)[0], t, q);
  assert.deepEqual(achar("itaú"), ["ITUB3", "ITSA4"], "a palavra inteira vem antes de quem só começa igual");
});

test("exige todas as palavras e ignora texto sem letras", () => {
  assert.deepEqual(achar("banco petrobras"), []);
  assert.deepEqual(achar("xyz"), []);
  assert.deepEqual(achar(" - "), []);
  assert.equal(buscar(lista, "banco", 2).length, 2);
  assert.ok(termosDeBusca(lista[1]).includes("banco"));
});
