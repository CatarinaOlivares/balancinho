import assert from "node:assert/strict";
import { test } from "node:test";
import { conferir, situacaoFicha } from "../scripts/conferir.mjs";

const HOJE = "2026-12-30";
const empresa = { id: "1", entregue: "2026-11-11", trimestral: { datas: ["2026-06-30", "2026-09-30"] }, cotacao: { principal: "AZUL4", data: "2026-12-29", historico: [{}] } };
const opiniao = (data) => ({ tipo: "opiniao", data });
const ficha = { ticker: "AZUL4", cvm: "1", consultadoEm: "2026-12-28", revisadoEm: "2026-12-29", itens: [{ tipo: "fato", data: "2026-12-01" }, opiniao("2026-12-01"), opiniao("2026-12-02"), opiniao("2026-11-01")] };
const base = { geradoEm: HOJE, empresas: [empresa], fichas: [ficha], eventos: { AZUL: [] }, guardados: { basileia: { 1: { "2026-09-30": 0.15 } } }, ultimoCommit: HOJE, hoje: HOJE };

test("conferir: tudo em dia não pede nada, mesmo com uma opinião antiga entre outras novas", () => {
  const r = conferir(base);
  assert.deepEqual(r.fazer, []);
  assert.deepEqual(r.automatico, ["Site gerado em 30/12/2026.", "Preços de 29/12/2026.", "Balanços até o 3T26."]);
});

test("conferir: balanço novo, rascunho, notícia vencida e opiniões velhas pedem uma nova consulta", () => {
  assert.match(situacaoFicha(ficha, { ...empresa, entregue: "2026-12-29" }, HOJE), /balanço novo, entregue em 29\/12\/2026/);
  assert.match(situacaoFicha({ ...ficha, revisadoEm: null }, empresa, HOJE), /rascunho/);
  assert.match(situacaoFicha({ ...ficha, itens: [{ tipo: "fato", data: "2026-12-01", valeAte: "2026-12-20" }] }, empresa, HOJE), /1 notícia aparece como antiga\./);
  assert.match(situacaoFicha(ficha, empresa, "2027-04-01"), /1 notícia .*; 3 opiniões aparecem como antigas/);
});

test("conferir: avisa sobre site parado, pausa do GitHub, desdobramento novo e números guardados velhos", () => {
  const r = conferir({ ...base, geradoEm: "2026-12-20", ultimoCommit: "2026-11-01", empresas: [{ ...empresa, cotacao: { principal: "AZUL4", data: "2026-12-29", historico: null } }], guardados: { basileia: { 1: { "2025-06-30": 0.1 } } } });
  assert.equal(r.fazer.length, 4);
  for (const [k, x] of [/há 10 dias/, /60, o GitHub pausa/, /AZUL4: sem gráfico de preço/, /guardar-banco-central/].entries()) assert.match(r.fazer[k], x);
});

test("conferir: sem B3, não acusa falta de gráfico", () => {
  const r = conferir({ ...base, empresas: [{ ...empresa, cotacao: null }] });
  assert.deepEqual(r.fazer, []);
  assert.match(r.automatico[1], /Sem preços/);
});
