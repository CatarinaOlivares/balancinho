import assert from "node:assert/strict";
import { test } from "node:test";
import { ajustar, calendario, eventoSemRegistro, historicoDe, juntarCodigos } from "../scripts/historico.mjs";

const BB = [{ ex: "2024-04-16", fator: 2 }];
const ITAU = [{ ex: "2025-03-18", fator: 1.1 }, { ex: "2025-12-26", fator: 1.03 }];

test("divide o preço só antes do dia do evento", () => {
  assert.equal(ajustar(56.46, "2024-04-15", BB), 28.23);
  assert.equal(ajustar(27.91, "2024-04-16", BB), 27.91);
  assert.equal(ajustar(26.16, "2024-08-02", BB), 26.16);
});

test("acumula eventos seguidos e mantém dado ausente", () => {
  assert.equal(ajustar(113.3, "2025-01-31", ITAU), 100);
  assert.equal(ajustar(103, "2025-06-30", ITAU), 100);
  assert.equal(ajustar(null, "2025-06-30", ITAU), null);
});

test("troca de código: preço, volume e marca do código antigo passam para o novo", () => {
  const f = [{ data: "2024-11-14", precos: { TRPL4: 24, BBAS3: 20 }, volumes: { TRPL4: 5 }, marcados: ["TRPL4"] }, { data: "2024-11-18", precos: { ISAE4: 25 }, marcados: [] }];
  assert.deepEqual(juntarCodigos(f, { ISAE4: "TRPL4" }), [{ data: "2024-11-14", precos: { ISAE4: 24, BBAS3: 20 }, volumes: { ISAE4: 5 }, marcados: ["ISAE4"] }, { data: "2024-11-18", precos: { ISAE4: 25 }, volumes: undefined, marcados: [] }]);
  assert.equal(f[0].precos.TRPL4, 24, "não muda o original");
});

test("evento marcado pela B3 e não registrado derruba o histórico", () => {
  const f = [{ data: "2026-11-30", precos: { BBAS3: 20 }, marcados: [] }];
  const atual = { data: "2026-12-23", preco: 10 };
  assert.equal(eventoSemRegistro("2026-12-20", BB), true);
  assert.equal(eventoSemRegistro("2024-04-17", BB), false);
  assert.equal(historicoDe("BBAS3", f, BB, { ...atual, evento: "2026-12-20" }), null);
  assert.equal(historicoDe("BBAS3", f, undefined, atual), null);
  assert.equal(historicoDe("BBAS3", [{ ...f[0], marcados: ["BBAS3"] }], BB, atual), null);
  assert.deepEqual(historicoDe("BBAS3", f, BB, atual), [{ data: "2026-11-30", preco: 20 }, { data: "2026-12-23", preco: 10 }]);
});

test("calendário cobre 10 anos: meses, depois semanas, depois dias", () => {
  const c = calendario(new Date("2026-12-28T12:00:00Z")).map(([d]) => new Date(d).toISOString().slice(0, 10));
  assert.equal(c[0], "2016-11-30");
  assert.equal(c.at(-1), "2026-12-27");
  assert.ok(c.includes("2025-12-31") && c.includes("2024-12-31"), "fim de ano para os múltiplos");
  assert.ok(c.length < 350, String(c.length));
});
