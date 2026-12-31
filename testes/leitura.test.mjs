import assert from "node:assert/strict";
import { test } from "node:test";
import { comparar, concluir, concluirPreco, inicioComparado, janelasPreco, janelasResultado, numeros, posicaoAntes, recortarPreco, respostaEvolucao, resumir } from "../site/leitura.js";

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

test("resposta da evolução usa a mesma comparação do título dos gráficos", () => {
  // CPFL no 3T26: a frase dizia "subiu em 2 dos últimos 4 trimestres", e o título, "caiu 7,6% em um ano".
  const cpfl = { tipo: "geral", datas: DATAS, razoes: {}, valores: { receita: [11.33, 11.83, 11.34, 11.11, 10.87], lucro: [1.31, 1.5, 1.83, 1.37, 1.21] } };
  assert.equal(respostaEvolucao(cpfl, 5), "A receita e o lucro caíram em um ano.");
  assert.equal(respostaEvolucao({ ...cpfl, valores: { ...cpfl.valores, receita: [10, 1, 1, 1, 10.1] } }, 5), "A receita ficou estável, e o lucro caiu em um ano.");
  assert.equal(respostaEvolucao({ ...cpfl, valores: { ...cpfl.valores, receita: vazio } }, 5), "O lucro caiu em um ano.");
  assert.equal(respostaEvolucao(banco([1, 2, 3, 4, 5]), 5), "O lucro e o retorno subiram em um ano.");
  assert.equal(respostaEvolucao({ ...cpfl, datas: ["2021", "2022", "2023", "2024", "2025"].map((a) => `${a}-12-31`) }, 5, true), "A receita e o lucro caíram de 2021 a 2025.");
  assert.equal(respostaEvolucao(banco([1, -2, 3, 4, 5]), 5), "Houve prejuízo em 1 dos 5 trimestres.");
  assert.equal(respostaEvolucao(banco([1, null, 3, 4, null]), 5), null);
});

test("conclusão do gráfico em valores e em porcentagem", () => {
  assert.equal(concluir("O lucro", [100, 0, 0, 0, 108], DATAS), "O lucro subiu 8,0% em um ano");
  assert.equal(concluir("O lucro", [100, 0, 0, 0, 99], DATAS), "O lucro ficou estável em um ano");
  assert.equal(concluir("O retorno", [0.1, 0, 0, 0, 0.15], DATAS, { porcento: true }), "O retorno subiu de 10,0% para 15,0% em um ano");
  assert.equal(concluir("O lucro", vazio, DATAS), "O lucro: sem dado em 3T26");
});

test("conclusão em anos compara as pontas; sem dado no começo, usa o mais antigo e diz qual", () => {
  const anos = ["2016", "2017", "2018", "2019"].map((a) => `${a}-12-31`);
  const op = { n: 10, anual: true };
  assert.equal(concluir("O lucro", [100, 1, 1, 150], anos, op), "O lucro subiu 50,0% de 2016 a 2019");
  assert.equal(concluir("O lucro", [null, 100, 1, 90], anos, op), "O lucro caiu 10,0% de 2017 a 2019");
  assert.equal(concluir("O lucro", [100, 1, 1, 250], anos, op), "O lucro chegou a 2,5 vezes o valor de 2016");
  assert.equal(concluir("O retorno", [0.1, 0, 0, 0.2], anos, { ...op, porcento: true }), "O retorno foi de 10,0% em 2016 para 20,0% em 2019");
  assert.equal(semNbsp(concluir("O lucro", [null, null, null, 2e6], anos, op)), "O lucro: R$ 2,0 bi em 2019");
});

test("conclusão do preço compara as pontas do período", () => {
  const h = [{ data: "2025-12-30", preco: 20 }, { data: "2026-11-30", preco: 9 }, { data: "2026-12-23", preco: 10 }];
  assert.equal(semNbsp(concluirPreco(h, "1 ano")), "Em 1 ano, o preço caiu 50,0%: de R$ 20,00 para R$ 10,00");
  assert.equal(semNbsp(concluirPreco([h[2], h[2]], "3 meses")), "Em 3 meses, o preço ficou quase igual: R$ 10,00");
});

test("recorte do preço guarda o último fechamento de cada dia, semana ou mês", () => {
  const h = ["2025-12-01", "2025-12-30", "2026-10-05", "2026-10-09", "2026-10-12", "2026-12-22", "2026-12-23"].map((data, preco) => ({ data, preco }));
  assert.deepEqual(recortarPreco(h, "3m").map((p) => p.data), ["2026-10-05", "2026-10-09", "2026-10-12", "2026-12-22", "2026-12-23"]);
  assert.deepEqual(recortarPreco(h, "1a").map((p) => p.data), ["2025-12-30", "2026-10-09", "2026-10-12", "2026-12-23"]);
  assert.deepEqual(recortarPreco(h, "5a").map((p) => p.data), ["2025-12-30", "2026-10-12", "2026-12-23"]);
});

test("só oferece períodos que os dados cobrem", () => {
  assert.deepEqual(janelasPreco([{ data: "2025-12-30" }, { data: "2026-12-23" }]).map((x) => x[0]), ["3m", "1a"]);
  const e = (t, a) => ({ trimestral: { datas: Array(t) }, anual: a ? { datas: Array(a) } : null });
  assert.deepEqual(janelasResultado(e(5, 0)).map((x) => x[0]), ["1a"]);
  assert.deepEqual(janelasResultado(e(43, 10)).map((x) => x[0]), ["1a", "2a", "5a", "10a"]);
});

test("nenhuma frase recomenda ou julga a ação", () => {
  const textos = [...resumir(banco([1e6, 2e6, 3e6, 4e6, 5e6])), ...numeros(banco([1e6, 2e6, 3e6, 4e6, 5e6])).map((n) => n[3])].join(" ");
  assert.doesNotMatch(textos, /compr|vend[ae] a|barat|car[ao]\b|recomend/i);
});

test("inadimplência entra nos números do banco; atrasada, diz de qual trimestre é", () => {
  const com = (inadimplencia) => { const d = banco([1e6, 1e6, 1e6, 1e6, 1e6]); d.razoes.inadimplencia = inadimplencia; return numeros(d); };
  const achar = (lista) => lista.find(([nome]) => nome.startsWith("Inadimplência"));
  const [nome, , , frase, sinal] = achar(com([null, 0.02, 0.021, 0.0233, 0.0235]));
  assert.equal(nome, "Inadimplência");
  assert.equal(sinal, -1);
  assert.match(semNbsp(frase), /^De cada R\$ 100 emprestados, R\$ 2,35 /);
  assert.equal(achar(com([null, 0.02, 0.021, 0.0233, null]))[0], "Inadimplência (2T26)");
  assert.equal(achar(com(undefined)), undefined);
  assert.ok(!com([null, 0.02, 0.021, 0.0233, 0.0235]).some(([n]) => n === "Resultado da intermediação"));
});

test("a barra realçada é a mesma com que a conclusão compara", () => {
  const datas = ["2025-06-30", "2025-09-30", "2025-12-31", "2026-03-31", "2026-06-30", "2026-09-30"];
  assert.equal(inicioComparado([1, 2, 3, 4, 5, 6], datas, 5), 1, "um ano antes");
  assert.equal(inicioComparado([1, null, 3, 4, 5, 6], datas, 5), 2, "o mais antigo com dado");
  assert.equal(inicioComparado([1, 2, 3, 4, 5, null], datas, 5), null);
  assert.equal(inicioComparado([null, null, null, null, null, 6], datas, 5), null);
  assert.equal(inicioComparado([1, 2, 3], ["2023-12-31", "2024-12-31", "2025-12-31"], 2, true), 1);
});
