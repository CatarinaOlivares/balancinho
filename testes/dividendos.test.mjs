import assert from "node:assert/strict";
import { test } from "node:test";
import { baixarHistorico, baixarProventos, lerHistorico, lerSuplemento, proventosPorAcao, proventosPorMes } from "../scripts/dividendos.mjs";
import { volumesDe } from "../scripts/volumes.mjs";
import { escala } from "../site/formato.js";
import { calendarioProventos, recortarPreco, volumeDosPontos } from "../site/leitura.js";

const PN = "BRXXXXACNPR1", ON = "BRXXXXACNOR4", HOJE = "2026-12-28";
const paga = (valor, corte, isinCode = PN, label = "DIVIDENDO") => ({ isinCode, rate: valor, label, lastDatePrior: corte });
const monta = (cashDividends, stockDividends = []) => lerSuplemento([{ code: "XXXX", cashDividends, stockDividends }]);
const soma = (dados, negociados = [PN, ON]) => proventosPorAcao(dados, PN, new Set(negociados), HOJE);

test("ITUB4: 12 JCP mensais e 2 trimestrais dão R$ 0,93, sem o dividendo que saiu da janela", () => {
  const mensais = ["30/12/2025", "30/01/2026", "27/02/2026", "31/03/2026", "30/04/2026", "29/05/2026", "30/06/2026", "31/07/2026", "31/08/2026", "30/09/2026", "30/10/2026", "30/11/2026"];
  const dados = monta([...mensais.map((d) => paga("0,01818200000", d, PN, "JRS CAP PROPRIO")), paga("0,34888", "19/03/2026"), paga("0,36188", "18/06/2026"), paga("1,868223", "09/12/2025"), paga("9", "18/06/2026", ON)]);
  assert.equal(soma(dados), 0.9289);
});

test("provento anterior a desdobramento, bonificação ou grupamento é ajustado", () => {
  const com = (label, factor) => soma(monta([paga("1,00", "10/03/2026"), paga("0,10", "10/09/2026")], [{ isinCode: PN, label, factor, lastDatePrior: "01/06/2026" }]));
  assert.equal(com("DESDOBRAMENTO", "100,00"), 0.6);
  assert.equal(com("BONIFICACAO", "25,00"), 0.9);
  assert.equal(com("GRUPAMENTO", "0,10"), 10.1);
  assert.equal(com("CIS RED CAP", "100,00"), null);
});

test("zero é diferente de não saber", () => {
  assert.equal(soma(monta([])), 0);
  assert.equal(soma(monta([paga("5", "10/03/2026", PN, "REST CAP DIN")])), 0);
  assert.equal(soma(null), null);
  assert.equal(lerSuplemento(""), null);
  // Provento só num código que deixou de negociar: a ação pode ter mudado de código.
  assert.equal(soma(monta([paga("1,00", "10/03/2026", "BRXXXXACNPB0")])), null);
  assert.equal(soma(monta([paga("1,00", "10/03/2026", "BRXXXXACNPB0"), paga("1,00", "10/03/2026")])), 1);
});

test("resgate de ações deixa os proventos em branco; resgate de recibo de subscrição, não", () => {
  const com = (isinCode, lastDatePrior = "17/08/2026") => soma(monta([paga("1,00", "10/03/2026")], [{ isinCode, label: "RESG TOTAL RV", factor: "100,00", lastDatePrior }]));
  assert.equal(com("BRXXXXA04PC4"), null);
  assert.equal(com("BRXXXXR02OR9"), 1);
  assert.equal(com("BRXXXXA04PC4", "17/08/2025"), 1); // fora dos 12 meses
});

const linha = (corte, valueCash, typeStock = "ON", corporateAction = "DIVIDENDO") => ({ typeStock, corporateAction, valueCash, lastDatePriorEx: corte });

test("Copel: o pagamento com corte em 30/12/2025 sai dos 12 meses e aparece no ano anterior", () => {
  const h = lerHistorico({ results: [linha("30/11/2026", "0,16834337873"), linha("30/11/2026", "0,12491078702"), linha("29/04/2026", "0,23770345099"), linha("30/12/2025", "0,37036160091"), linha("30/12/2025", "0,45453469202"),
    linha("24/04/2025", "0,39850301"), linha("11/12/2024", "9"), linha("29/04/2026", "9", "PNB"), linha("29/04/2026", "9", "ON", "REST CAP DIN")] });
  const meses = proventosPorMes(h, "CPLE3", [], 0.531, "2026-12-30");
  assert.deepEqual(meses, [{ mes: "2025-04", valor: 0.3985, conta: false }, { mes: "2025-12", valor: 0.8249, conta: false }, { mes: "2026-04", valor: 0.2377, conta: true }, { mes: "2026-11", valor: 0.2933, conta: true }]);
  assert.equal(proventosPorMes(h, "CPLE3", [], 0.9, "2026-12-30"), null, "não bate com o yield: some em vez de mostrar número errado");
  assert.equal(proventosPorMes(h, "CPLE3", undefined, 0.531, "2026-12-30"), null, "sem desdobramentos conferidos");
  const c = calendarioProventos({ ate: "2026-12-30", meses });
  assert.equal(c.datas.length, 25);
  assert.deepEqual([c.datas[0], c.datas.at(-1)], ["2024-12", "2026-12"]);
  assert.deepEqual(c.escritos.map((i) => c.datas[i]), ["2025-12", "2025-04", "2026-11", "2026-04"]);
  assert.ok(c.cinzas.includes(c.datas.indexOf("2025-12")) && !c.cinzas.includes(c.datas.indexOf("2026-04")));
  assert.equal(calendarioProventos({ ate: "2026-12-30", meses: [] }), null);
});

test("proventos por mês: corte recente que falta no serviço do yield não derruba o gráfico", () => {
  const h = lerHistorico({ results: [linha("30/12/2026", "0,08", "ON"), linha("03/12/2026", "0,23", "ON")] });
  assert.deepEqual(proventosPorMes(h, "EQTL3", [], 0.23, "2026-12-31"), [{ mes: "2026-12", valor: 0.23, conta: true }]);
  assert.equal(proventosPorMes(h, "EQTL3", [], 0.31, "2026-12-31")[0].valor, 0.31);
  assert.equal(proventosPorMes(h, "EQTL3", [], 0.23, "2027-01-20"), null, "diferença antiga não é atraso");
});

test("rótulos do calendário: um só quando dois valores parecidos ficam perto, e nenhum para centavos", () => {
  const meses = [["2025-12", 0.41, false], ["2026-01", 0.02, true], ["2026-07", 0.37, true], ["2026-10", 0.37, true], ["2026-12", 0.38, true]].map(([mes, valor, conta]) => ({ mes, valor, conta }));
  const c = calendarioProventos({ ate: "2026-12-31", meses });
  assert.deepEqual(c.escritos.map((i) => c.datas[i]), ["2025-12", "2026-12"]);
  const vizinhas = calendarioProventos({ ate: "2026-12-31", meses: [{ mes: "2026-04", valor: 0.91, conta: true }, { mes: "2026-05", valor: 0.56, conta: true }] });
  assert.deepEqual(vizinhas.escritos.map((i) => vizinhas.datas[i]), ["2026-04"], "o rótulo da menor cairia sobre a maior");
});

test("proventos por mês: ajusta desdobramento e separa o mês do limite", () => {
  const h = lerHistorico({ results: [linha("10/06/2025", "1,00", "PN"), linha("20/06/2025", "2,00", "PN")] });
  const meses = proventosPorMes(h, "XXXX4", [{ ex: "2026-01-05", fator: 2 }], 1, "2026-06-15");
  assert.deepEqual(meses, [{ mes: "2025-06", valor: 0.5, conta: false }, { mes: "2025-06", valor: 1, conta: true }]);
  const c = calendarioProventos({ ate: "2026-06-15", meses });
  assert.equal(c.datas.filter((d) => d === "2025-06").length, 2);
});

test("histórico de proventos lê todas as páginas, repete quem falha e avisa", async (t) => {
  const avisos = []; let quedas = 0;
  t.mock.method(console, "warn", (x) => avisos.push(x));
  t.mock.method(globalThis, "fetch", async (url) => {
    const { tradingName, pageNumber } = JSON.parse(Buffer.from(url.split("/").at(-1), "base64"));
    if (tradingName === "RUIM") return { ok: true, json: async () => ({}) };
    if (pageNumber === 2 && quedas++ === 0) throw new Error("timeout");
    return { ok: true, json: async () => ({ page: { totalPages: 2 }, results: [linha("10/06/2025", String(pageNumber), pageNumber === 1 ? "ON" : "PN")] }) };
  });
  const m = await baixarHistorico([["AAAA", "BOA"], ["BBBB", "RUIM"]], { pausa: 1 });
  assert.deepEqual(m.get("AAAA").map((x) => x.tipo), ["ON", "PN"]);
  assert.equal(m.has("BBBB"), false);
  assert.match(avisos.join(), /BBBB \(resposta sem páginas\)/);
});

test("volume soma a semana e o mês inteiros e segue depois de volumes.json", () => {
  const base = { datas: ["2026-11-30", "2026-12-01", "2026-12-02"], tickers: { XXXX4: [10, 20, null] } };
  const v = volumesDe("XXXX4", base, [{ data: "2026-12-01", volumes: { XXXX4: 999 } }, { data: "2026-12-04", volumes: { XXXX4: 5 } }]);
  assert.deepEqual(v.dia, { "2026-11-30": 10, "2026-12-01": 20, "2026-12-04": 5 });
  assert.deepEqual(Object.values(v.semana), [35]);
  assert.deepEqual(v.mes, { "2026-11": 10, "2026-12": 25 });
  const pontos = recortarPreco([{ data: "2026-11-30", preco: 1 }, { data: "2026-12-04", preco: 2 }], "5a");
  assert.deepEqual(volumeDosPontos(pontos, v, "5a"), [10, 25]);
  assert.equal(volumeDosPontos(pontos, null, "5a"), null);
  assert.equal(volumesDe("YYYY3", base, []), null);
});

test("eixo ajustado envolve os valores sem começar no zero", () => {
  const m = escala(36.2, 44.8);
  assert.ok(m[0] > 30 && m[0] <= 36.2 && m.at(-1) >= 44.8, m.join());
});

test("pedido que falha é repetido; quem falha sempre aparece no log", async (t) => {
  const pedidos = {}, avisos = [];
  t.mock.method(console, "warn", (x) => avisos.push(x));
  t.mock.method(globalThis, "fetch", async (url) => {
    const raiz = JSON.parse(Buffer.from(url.split("/").at(-1), "base64")).issuingCompany;
    pedidos[raiz] = (pedidos[raiz] ?? 0) + 1;
    if (raiz === "RUIM" || (raiz === "BBAS" && pedidos.BBAS < 4)) throw new Error("fetch failed");
    return { ok: true, text: async () => (raiz === "MRFG" ? "" : JSON.stringify([{ code: raiz }])) };
  });
  const m = await baixarProventos(["BBAS", "ITUB", "RUIM", "MRFG", "ITUB"], { pausa: 1 });
  assert.deepEqual([...m.keys()].sort(), ["BBAS", "ITUB"]);
  assert.deepEqual(pedidos, { BBAS: 4, ITUB: 1, RUIM: 6, MRFG: 1 });
  assert.match(avisos.join(), /RUIM \(fetch failed\)/);
});

test("B3 muda no começo: os primeiros voltam ao fim da fila e nenhum se perde", async (t) => {
  const raizes = Array.from({ length: 60 }, (_, i) => `E${String(i).padStart(3, "0")}`);
  const inicio = Date.now(), avisos = [];
  t.mock.method(console, "warn", (x) => avisos.push(x));
  t.mock.method(globalThis, "fetch", async (url) => {
    if (Date.now() - inicio < 80) { await new Promise((ok) => setTimeout(ok, 15)); throw new Error("timeout"); }
    return { ok: true, text: async () => JSON.stringify([{ code: JSON.parse(Buffer.from(url.split("/").at(-1), "base64")).issuingCompany }]) };
  });
  assert.equal((await baixarProventos(raizes, { pausa: 1 })).size, 60);
  assert.equal(avisos.length, 0);
});

test("B3 fora do ar: respeita o prazo e avisa", async (t) => {
  t.mock.method(console, "warn", () => {});
  t.mock.method(globalThis, "fetch", async () => { throw new Error("timeout"); });
  const inicio = Date.now();
  await assert.rejects(baixarProventos(Array.from({ length: 500 }, (_, i) => String(i)), { pausa: 20, prazo: 100, tentativas: 99 }), /só 0 de 500/);
  assert.ok(Date.now() - inicio < 1000);
});
