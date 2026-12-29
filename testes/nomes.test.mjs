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
  const nova = identificar({ id: "99999", tickers: ["NOVA3"], nome: "NOVA S.A.", setor: "Outros" });
  assert.equal(nova.nome, "NOVA S.A.", "sem nome conhecido, fica o da CVM");
  assert.equal(nova.razaoSocial, undefined);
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

test("recuperação judicial e liquidação continuam junto do nome", () => {
  const nome = (id, razao) => identificar({ id, tickers: [], nome: razao, setor: "" }).nome;
  assert.equal(nome("11312", "OI S.A. - EM RECUPERAÇÃO JUDICIAL"), "Oi – em recuperação judicial");
  assert.equal(nome("7595", "INEPAR S.A. INDUSTRIA E CONSTRUCOES EM RECUPERACAO JUDICIAL"), "Inepar – em recuperação judicial");
  assert.equal(nome("16438", "SUL 116 PARTICIPAÇÕES S.A. - Em liquidação"), "Sul 116 Participações – em liquidação");
  assert.equal(nome("11312", "OI S.A."), "Oi", "o aviso some quando a CVM o retira");
});

test("nome inteiro digitado vem antes de empresa maior com a mesma palavra", () => {
  const suzanos = [["9067", "NEMO3", "SUZANO HOLDING S.A."], ["13986", "SUZB3", "SUZANO S.A."]].map(([id, t, nome]) => identificar({ id, tickers: [t], nome, setor: "" }));
  assert.deepEqual(buscar(suzanos, "suzano").map((e) => e.id), ["13986", "9067"]);
});
