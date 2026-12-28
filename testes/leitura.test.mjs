import assert from "node:assert/strict";
import { test } from "node:test";
import { comparar, concluir, concluirPreco, numeros, posicaoAntes, respostaTrimestres, resumir } from "../site/leitura.js";

const DATAS = ["2025-09-30", "2025-12-31", "2026-03-31", "2026-06-30", "2026-09-30"];
const vazio = Array(5).fill(null);
const banco = (lucro, extra = {}) => ({ tipo: "banco", datas: DATAS, razoes: { roe: [0.2, 0.2, 0.2, 0.2, 0.2083] },
  valores: { lucro, receita: vazio, plControl: [100e6, 100e6, 100e6, 100e6, 110e6], perdasCredito: vazio, resultadoBruto: vazio, ...extra } });
const semNbsp = (s) => s.replace(/\u00a0/g, " ");

test("acha o trimestre anterior e o mesmo trimestre do ano anterior", () => {
  assert.equal(posicaoAntes(DATAS, 3), 3);
  assert.equal(posicaoAntes(DATAS, 12), 0);
  assert.equal(posicaoAntes(["2023-02-28", "2024-02-29"], 12), 0);
  assert.equal(posicaoAntes(["2025-12-31", "2026-09-30"], 3), -1);
});

test("compara alta, queda e estabilidade; sem base válida não há porcentagem", () => {
  assert.equal(comparar(110, 100, "antes"), "10,0% a mais que antes");
  assert.equal(comparar(90, 100, "antes"), "10,0% a menos que antes");
  assert.equal(comparar(101, 100, "antes"), "quase o mesmo que antes");
  for (const [a, b] of [[null, 100], [100, null], [100, -5], [100, 0], [-1, 100]]) assert.equal(comparar(a, b, "antes"), null);
});

test("resumo do banco compara com o trimestre anterior e com um ano antes", () => {
  const [f] = resumir(banco([11306000, 11907000, 11636000, 11979000, 12227000]));
  assert.equal(semNbsp(f), "Lucrou R$ 12,2 bi no 3T26: 2,1% a mais que no trimestre anterior e 8,1% a mais que um ano antes.");
});

test("prejuízo é dito por extenso, sem porcentagem", () => {
  const [f] = resumir(banco([2e6, 1e6, 1e6, -3e6, -1e6]));
  assert.equal(semNbsp(f), "Teve prejuízo de R$ 1,0 bi no 3T26. No trimestre anterior, prejuízo de R$ 3,0 bi; um ano antes, lucro de R$ 2,0 bi.");
});

test("dado ausente some da frase, nunca vira zero", () => {
  assert.equal(semNbsp(resumir(banco([null, null, null, null, 1e6]))[0]), "Lucrou R$ 1,0 bi no 3T26.");
  assert.ok(!resumir(banco([1e6, 1e6, 1e6, 1e6, null])).some((f) => /lucr|preju/i.test(f)));
  assert.ok(!numeros(banco([1e6, 1e6, 1e6, 1e6, 1e6])).some(([nome]) => nome === "Perdas com crédito"));
});

test("resposta dos trimestres conta altas e prejuízos", () => {
  assert.match(respostaTrimestres(banco([11306, 11907, 11636, 11979, 12227])), /subiu em 3 dos últimos 4/);
  assert.equal(respostaTrimestres(banco([1, 2, 3, 4, 5])), "O lucro subiu a cada trimestre.");
  assert.equal(respostaTrimestres(banco([1, -2, 3, 4, 5])), "Houve prejuízo em 1 dos 5 trimestres.");
  assert.equal(respostaTrimestres(banco([1, null, 3, 4, 5])), null);
});

test("conclusão do gráfico em valores e em porcentagem", () => {
  assert.equal(concluir("O lucro", [100, 0, 0, 0, 108], DATAS), "O lucro subiu 8,0% em um ano");
  assert.equal(concluir("O lucro", [100, 0, 0, 0, 99], DATAS), "O lucro ficou estável em um ano");
  assert.equal(concluir("O retorno", [0.1, 0, 0, 0, 0.15], DATAS, true), "O retorno subiu de 10,0% para 15,0% em um ano");
  assert.equal(concluir("O lucro", vazio, DATAS), "O lucro: sem dado no 3T26");
});

test("conclusão do preço usa o mesmo mês do ano anterior", () => {
  const h = [{ data: "2025-12-30", preco: 20 }, { data: "2026-11-30", preco: 9 }, { data: "2026-12-23", preco: 10 }];
  assert.equal(concluirPreco(h), "A ação está 50,0% abaixo do preço do fim de dez/25");
});

test("nenhuma frase recomenda ou julga a ação", () => {
  const textos = [...resumir(banco([1e6, 2e6, 3e6, 4e6, 5e6])), ...numeros(banco([1e6, 2e6, 3e6, 4e6, 5e6])).map((n) => n[3])].join(" ");
  assert.doesNotMatch(textos, /compr|vend[ae] a|barat|car[ao]\b|recomend/i);
});
