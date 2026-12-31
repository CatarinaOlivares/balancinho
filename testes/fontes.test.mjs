import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { avisoIdade, avisoNoticia, problemas, separar, visivel, dividir } from "../site/fichas.js";

const pasta = new URL("../site/fontes/", import.meta.url);
const ler = (n) => JSON.parse(readFileSync(new URL(n, pasta), "utf8"));
const hoje = new Date().toISOString().slice(0, 10);
const indice = ler("indice.json");

test("índice e arquivos de ficha combinam", () => {
  const arquivos = readdirSync(pasta).filter((n) => !["indice.json", "estudos.json"].includes(n)).map((n) => n.replace(".json", "")).sort();
  assert.deepEqual(Object.values(indice).sort(), arquivos);
  for (const [cvm, ticker] of Object.entries(indice)) {
    const f = ler(`${ticker}.json`);
    assert.equal(f.cvm, cvm);
    assert.equal(f.ticker, ticker);
  }
});

test("fichas publicadas não têm problemas", () => {
  for (const t of Object.values(indice)) assert.deepEqual(problemas(ler(`${t}.json`), hoje), [], t);
});

test("estudos têm autor, ano, resumo curto e link", () => {
  for (const e of ler("estudos.json")) assert.ok(e.autor && e.ano > 1990 && e.titulo && e.resumo.length <= 280 && /^https:/.test(e.link), e.titulo);
});

test("validação aponta data futura, link inseguro, opinião sem argumento e fato com preço-alvo", () => {
  const item = { tipo: "opiniao", origem: "casa", data: "2026-01-02", consultadoEm: "2026-01-02", autor: "A", titulo: "T", resumo: "R", argumento: "X", precoAlvo: null, link: "https://a.b" };
  const com = (extra) => problemas({ consultadoEm: "2026-01-02", revisadoEm: null, itens: [{ ...item, ...extra }] }, "2026-01-03").length;
  assert.equal(com({}), 0);
  assert.equal(com({ data: "2026-02-01" }), 1);
  assert.equal(com({ link: "http://a.b" }), 1);
  assert.equal(com({ link: "javascript:alert(1)" }), 1);
  assert.equal(com({ argumento: null }), 1);
  assert.equal(com({ resumo: "x".repeat(281) }), 1);
  assert.equal(com({ tipo: "fato", argumento: null, precoAlvo: 10 }), 1);
});

test("validação da origem dos dividendos: pontos curtos, poucos e com fonte", () => {
  const ponto = { titulo: "T", texto: "X", fonte: "F", link: "https://a.b" };
  const com = (extra, dividendos = {}) => problemas({ consultadoEm: "2026-01-02", revisadoEm: null, itens: [], dividendos: { conclusao: "C", motivos: [{ ...ponto, ...extra }], atencao: [ponto], ...dividendos } }, "2026-01-03").length;
  assert.equal(com({}), 0);
  assert.equal(com({ fonte: null, link: null }), 0);
  assert.equal(com({ link: null }), 1);
  assert.equal(com({ link: "http://a.b" }), 1);
  assert.equal(com({ texto: "x".repeat(181) }), 1);
  assert.equal(com({}, { atencao: [] }), 1);
  assert.equal(com({}, { atencao: Array(5).fill(ponto) }), 1);
  assert.equal(com({}, { conclusao: "" }), 1);
});

test("validação das notas dos gráficos: curtas, com fonte e uma por barra", () => {
  const nota = { medida: "lucro-liquido", periodo: "2025-12-31", texto: "T", fonte: "F", link: "https://a.b" };
  const com = (...notas) => problemas({ consultadoEm: "2026-01-02", revisadoEm: null, itens: [], notas }, "2026-01-03").length;
  assert.equal(com(nota, { ...nota, anual: true }), 0);
  assert.equal(com({ ...nota, medida: "roe" }), 1);
  assert.equal(com({ ...nota, texto: "x".repeat(41) }), 1);
  assert.equal(com({ ...nota, link: null }), 1);
  assert.equal(com({ ...nota, periodo: "2025-09-30", anual: true }), 1);
  assert.equal(com(nota, { ...nota }), 2);
});

test("ficha sem revisão só aparece no computador de quem edita", () => {
  assert.equal(visivel({ revisadoEm: null }, false), false);
  assert.equal(visivel({ revisadoEm: null }, true), true);
  assert.equal(visivel({ revisadoEm: "2026-12-28" }, false), true);
  assert.equal(visivel(null, true), false);
});

test("no máximo 3 fatos em destaque, do mais novo ao mais antigo", () => {
  const fato = (data, destaque) => ({ tipo: "fato", data, destaque });
  const r = separar({ itens: [fato("2026-01-01"), fato("2026-05-01", false), fato("2026-04-01"), fato("2026-03-01"), fato("2026-02-01"), { tipo: "opiniao", data: "2026-01-01" }] });
  assert.deepEqual(r.principais.map((x) => x.data), ["2026-04-01", "2026-03-01", "2026-02-01"]);
  assert.deepEqual(r.outros.map((x) => x.data), ["2026-05-01", "2026-01-01"]);
  assert.equal(r.opinioes.length, 1);
});

test("a lista mostra 4 itens e guarda os outros no +", () => {
  const n = (q) => Array.from({ length: q }, (_, k) => k + 1);
  assert.deepEqual(dividir(n(6)), { aVista: [1, 2, 3, 4], resto: [5, 6] });
  assert.deepEqual(dividir(n(4)).resto, [], "com 4 itens não há +");
  assert.deepEqual(dividir(n(2)).aVista, [1, 2]);
  const datas = ["2026-12-16", "2026-11-03", "2026-10-26", "2026-11-30", "2026-08-17"].map((data) => ({ data }));
  assert.deepEqual(dividir(datas).aVista.map((x) => x.data), ["2026-12-16", "2026-11-30", "2026-11-03", "2026-10-26"], "à vista, do mais novo ao mais antigo");
});

test("avisa quando a opinião é antiga ou anterior ao balanço", () => {
  assert.equal(avisoIdade({ data: "2026-11-04" }, "2026-12-28", { entregue: "2026-11-03", trimestre: "2026-09-30" }), null);
  assert.match(avisoIdade({ data: "2026-11-02" }, "2026-12-28", { entregue: "2026-11-03", trimestre: "2026-09-30" }), /último balanço/);
  assert.match(avisoIdade({ data: "2026-11-04" }, "2027-02-20", { entregue: "2026-11-03", trimestre: "2026-09-30" }), /108 dias/);
});

test("avisa quando a notícia é antiga ou o prazo citado passou", () => {
  assert.equal(avisoNoticia({ data: "2026-10-01" }, "2026-12-30"), null, "90 dias ainda não é antiga");
  assert.match(avisoNoticia({ data: "2026-08-17" }, "2026-12-30"), /135 dias/);
  const leilao = { data: "2026-12-23", valeAte: "2027-01-28" };
  assert.equal(avisoNoticia(leilao, "2027-01-28"), null);
  assert.match(avisoNoticia(leilao, "2027-01-29"), /prazo citado já passou/);
});

test("validação aceita prazo futuro em notícia e recusa prazo errado", () => {
  const com = (extra) => problemas({ consultadoEm: "2026-01-02", revisadoEm: null, itens: [{ tipo: "fato", origem: "oficial", data: "2026-01-02", consultadoEm: "2026-01-02", autor: "A", titulo: "T", resumo: "R", argumento: null, precoAlvo: null, link: "https://a.b", ...extra }] }, "2026-01-03").length;
  assert.equal(com({ valeAte: "2027-01-28" }), 0);
  assert.equal(com({ valeAte: "2025-12-31" }), 1);
  assert.equal(com({ valeAte: "2027-13-01" }), 1);
  assert.equal(com({ valeAte: "28/01/2027" }), 1);
  assert.equal(com({ valeAte: "2027-01-28", tipo: "opiniao", argumento: "X" }), 1);
});

test("opinião sobre o último balanço não é anterior a ele, mesmo publicada antes da entrega à CVM", () => {
  const bradesco = { data: "2026-10-23", trimestre: "2026-09-30" };
  assert.equal(avisoIdade(bradesco, "2026-12-28", { entregue: "2026-10-26", trimestre: "2026-09-30" }), null);
  assert.match(avisoIdade(bradesco, "2027-02-10", { entregue: "2027-02-05", trimestre: "2026-12-31" }), /último balanço/, "com balanço novo, o aviso volta");
});
