import assert from "node:assert/strict";
import { test } from "node:test";
import { completarComIndividual, dividir, dozeMeses, fimDoMes, mesesEntre, nomeSetor, receitaSemDescontos, valorAno, valorTrimestre } from "../scripts/calculo.mjs";

test("fim do mês atravessa o ano e respeita fevereiro", () => {
  assert.equal(fimDoMes("2026-03-31", -3), "2025-12-31");
  assert.equal(fimDoMes("2024-05-31", -3), "2024-02-29");
  assert.equal(mesesEntre("2026-01-01", "2026-09-30"), 9);
});

test("usa o trimestre isolado quando a empresa informa", () => {
  const p = new Map([["2026-01-01|2026-09-30", 30], ["2026-07-01|2026-09-30", 11]]);
  assert.equal(valorTrimestre(p, "2026-09-30"), 11);
});

test("4º trimestre é o ano menos os nove meses", () => {
  const p = new Map([["2025-01-01|2025-09-30", 70], ["2025-01-01|2025-12-31", 100]]);
  assert.equal(valorTrimestre(p, "2025-12-31"), 30);
  assert.equal(valorAno(p, "2025-12-31"), 100);
});

test("ano fiscal que não começa em janeiro", () => {
  const p = new Map([["2025-04-01|2025-12-31", 70], ["2025-04-01|2026-03-31", 100]]);
  assert.equal(valorTrimestre(p, "2026-03-31"), 30);
});

test("sem o acumulado anterior não inventa valor", () => {
  assert.equal(valorTrimestre(new Map([["2025-01-01|2025-12-31", 100]]), "2025-12-31"), null);
});

test("doze meses exige quatro trimestres seguidos", () => {
  const d = ["2025-03-31", "2025-06-30", "2025-09-30", "2025-12-31"];
  assert.equal(dozeMeses(d, [1, 2, 3, 4], 3), 10);
  assert.equal(dozeMeses(d, [1, null, 3, 4], 3), null);
  assert.equal(dozeMeses(["2024-12-31", "2025-06-30", "2025-09-30", "2025-12-31"], [1, 2, 3, 4], 3), null);
});

test("receita entregue já com despesas descontadas fica sem dado só naquele período", () => {
  const q1 = "2026-01-01|2026-03-31", q3 = "2026-07-01|2026-09-30";
  const receita = new Map([[q1, 1391], [q3, 8317]]);
  const limpa = (nome, valor) => [...receitaSemDescontos(receita, [["Receita de seguros", new Map([[q1, 7912]])], [nome, new Map([[q1, valor]])]]).keys()];
  assert.deepEqual(limpa("Despesa de seguros", -6684), [q3]);
  assert.deepEqual(limpa("Custos dos serviços prestados", -10), [q3]);
  // Impostos, devoluções e estornos fazem parte da receita líquida.
  for (const n of ["Deduções da receita bruta", "Reversão de Provisões e Recuperação de Despesas"]) assert.deepEqual(limpa(n, -10), [q1, q3], n);
  assert.deepEqual(limpa("Despesa de seguros", 0), [q1, q3]);
  assert.equal(receita.size, 2);
});

test("setor: tira o prefixo de holding e junta as duas grafias", () => {
  assert.equal(nomeSetor("Emp. Adm. Part. - Máqs., Equip., Veíc. e Peças"), "Máquinas, Equipamentos, Veículos e Peças");
  assert.equal(nomeSetor("Emp. Adm. Part. - Const. Civil, Mat. Const. e Decoração"), nomeSetor("Construção Civil, Mat. Constr. e Decoração"));
  assert.equal(nomeSetor("Bancos"), "Bancos");
  assert.equal(nomeSetor(""), "Outros");
});

test("divisão por base zero ou negativa não gera índice", () => {
  assert.equal(dividir(10, 0), null);
  assert.equal(dividir(10, -5), null);
  assert.equal(dividir(-10, 5), -2);
});

test("individual só completa anos sem consolidado", () => {
  const con = { saldo: new Map([["1|a", new Map([["2026-03-31", 5]])]]), fluxo: new Map() };
  const ind = { saldo: new Map([["1|a", new Map([["2025-12-31", 3], ["2026-06-30", 9]])]]), fluxo: new Map() };
  completarComIndividual(con, ind);
  assert.deepEqual([...con.saldo.get("1|a")], [["2026-03-31", 5], ["2025-12-31", 3]]);
});
