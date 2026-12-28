import test from "node:test";
import assert from "node:assert/strict";
import { semQuebra } from "../site/formato.js";

test("valor em reais não se parte no fim da linha", () => {
  assert.equal(semQuebra("lucro de R$ 47,7 bi no ano"), "lucro de R$\u00a047,7\u00a0bi no ano");
  assert.equal(semQuebra("em 10 milhas"), "em 10 milhas");
  assert.equal(semQuebra(null), null);
});
