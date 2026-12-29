import test from "node:test";
import assert from "node:assert/strict";
import { semQuebra, inicial } from "../site/formato.js";

test("valor em reais não se parte no fim da linha", () => {
  assert.equal(semQuebra("lucro de R$ 47,7 bi no ano"), "lucro de R$\u00a047,7\u00a0bi no ano");
  assert.equal(semQuebra("em 10 milhas"), "em 10 milhas");
  assert.equal(semQuebra(null), null);
});

test("inicial que substitui o logo pula 'Banco', 'Companhia' e afins", () => {
  const casos = { "ITAU UNIBANCO HOLDING S.A.": "I", "BCO BRADESCO S.A.": "B", "BCO SANTANDER (BRASIL) S.A.": "S", "BANCO DO BRASIL S.A.": "B", "CIA ENERGETICA DE BRASILIA": "E",
    "COMPANHIA DE SANEAMENTO": "S", "Átomo S.A.": "Á", "3TENTOS AGROINDUSTRIAL S.A.": "3", "EMPRESAS UNIDAS": "E", "ELETROBRAS": "E", "BANCO": "B", "": "?" };
  for (const [nome, letra] of Object.entries(casos)) assert.equal(inicial(nome), letra, nome);
});
