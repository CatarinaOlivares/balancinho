import assert from "node:assert/strict";
import { test } from "node:test";
import { baixarProventos, lerSuplemento, proventosPorAcao } from "../scripts/dividendos.mjs";
import { volumesDe } from "../scripts/volumes.mjs";
import { escala } from "../site/formato.js";
import { recortarPreco, volumeDosPontos } from "../site/leitura.js";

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
