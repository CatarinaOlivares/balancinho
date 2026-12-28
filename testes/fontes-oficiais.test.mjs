import assert from "node:assert/strict";
import { test } from "node:test";
import { lerInadimplencia, lerIndices, trimestres } from "../scripts/capital.mjs";
import { lerFatos, titulo } from "../scripts/fatos.mjs";
import { contaDeProventos } from "../scripts/proventos.mjs";
import { concluirProventos } from "../site/leitura.js";

test("Basileia: ignora vazio, aceita repetição igual e anula valores em conflito", () => {
  const r = lerIndices([{ CodInst: "A", Saldo: "0.15448" }, { CodInst: "A", Saldo: "0.15448" }, { CodInst: "B", Saldo: null }, { CodInst: "C", Saldo: "0.1" }, { CodInst: "C", Saldo: "0.2" }]);
  assert.equal(r.get("A"), 0.1545);
  assert.equal(r.has("B"), false);
  assert.equal(r.get("C"), null);
});

test("inadimplência: divide pela carteira total e recusa dado ausente ou em conflito", () => {
  const l = (CodInst, NomeColuna, Saldo) => ({ CodInst, NomeColuna, Saldo });
  const r = lerInadimplencia([l("A", "Inadimplência ", "28446301847.13"), l("A", "Total Geral", "1211388486510.49"), l("A", "Total Geral", "1211388486510.49"),
    l("B", "Inadimplência", null), l("B", "Total Geral", "10"), l("C", "Inadimplência", "1"), l("C", "Inadimplência", "2"), l("C", "Total Geral", "10"), l("D", "Inadimplência", "1"), l("E", "Inadimplência", "0"), l("E", "Total Geral", "5")]);
  assert.deepEqual([...r], [["A", 0.0235], ["E", 0]]);
});

test("Basileia: só pede trimestres já encerrados", () => {
  assert.deepEqual(trimestres(2026, new Date("2026-09-30T00:00:00Z")), [202603, 202606]);
  assert.equal(trimestres(2026, new Date("2026-10-01T00:00:00Z")).at(-1), 202609);
});

test("fatos: filtra categoria e data, fica com a última versão e no máximo 3", () => {
  const h = Object.fromEntries(["CNPJ_Companhia", "Data_Referencia", "Categoria", "Assunto", "Data_Entrega", "Versao", "Link_Download"].map((n, i) => [n, i]));
  const l = (cat, assunto, data, versao = "1", link = "https://www.rad.cvm.gov.br/x") => [["1", data, cat, assunto, data, versao, link + versao], h];
  const f = lerFatos([l("Fato Relevante", "A", "2026-01-01"), l("Fato Relevante", "B", "2026-02-01"), l("Fato Relevante", "B", "2026-02-01", "2"), l("Fato Relevante", "C", "2026-03-01"),
    l("Fato Relevante", "D", "2026-04-01"), l("Assembleia", "E", "2026-05-01"), l("Fato Relevante", "Velho", "2020-01-01"), l("Fato Relevante", "Outro site", "2026-06-01", "1", "https://exemplo.com/")], "2025-12-28").get("1");
  assert.deepEqual(f.map((x) => x.titulo), ["D", "C", "B"]);
  assert.match(f[2].link, /x2$/);
});

test("fatos: arruma o título sem mudar o conteúdo", () => {
  assert.equal(titulo("Fato Relevante - Eleição de  diretor"), "Eleição de diretor");
  assert.equal(titulo("ATUALIZAÇÃO DO CRONOGRAMA"), "Atualização do cronograma");
  assert.equal(titulo("  "), null);
});

test("proventos: reconhece pagamentos e recusa minoritários, recebimentos e juros de dívida", () => {
  for (const d of ["Dividendos pagos", "Juros Pagos sobre o Capital Próprio e Dividendos", "Pagamento de dividendos e JCP", "Dividendos / Juros sobre o Capital Próprio Pagos"]) assert.ok(contaDeProventos("6.03.07", d), d);
  for (const d of ["Juros Pagos", "Dividendos pagos a acionistas não controladores", "Dividendos pagos a minoritários", "Dividendos recebidos", "Proventos de Empréstimos"]) assert.ok(!contaDeProventos("6.03.07", d), d);
  assert.ok(!contaDeProventos("6.02.01", "Dividendos pagos"));
});

test("frase de proventos trata prejuízo, zero e dado ausente", () => {
  const f = (proventos, lucro) => concluirProventos({ datas: ["2025-12-31"], valores: { proventos: [proventos], lucro: [lucro] } })?.replace(/\u00a0/g, " ");
  assert.equal(f(5e6, 10e6), "Pagou R$ 5,0 bi em 2025, o equivalente a 50,0% do lucro do ano");
  assert.equal(f(38.5e6, 1e6), "Pagou R$ 38,5 bi em 2025, 38,5 vezes o lucro do ano");
  assert.equal(f(5e6, -1), "Pagou R$ 5,0 bi em 2025, mesmo com prejuízo no ano");
  assert.equal(f(0, 10e6), "Não pagou proventos em 2025");
  assert.equal(f(null, 10e6) ?? null, null);
});
