// Confere os JSON gerados (rode `npm run atualizar` antes).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const ler = (p) => JSON.parse(readFileSync(new URL(`../site/dados/${p}`, import.meta.url), "utf8"));
const indice = ler("indice.json").empresas;
const todas = indice.map((e) => ler(`empresas/${e.id}.json`));
const porTicker = (t) => todas.find((e) => e.tickers.includes(t));

test("WEG 3T26 confere com o balanço publicado", () => {
  const { datas, valores } = porTicker("WEGE3").trimestral;
  const i = datas.indexOf("2026-09-30");
  assert.equal(valores.receita[i], 10860809);
  assert.equal(valores.lucro[i], 1665222);
});

test("lucro é o dos acionistas da controladora, sem a parte dos minoritários", () => {
  let conferidos = 0;
  for (const e of todas) {
    const linha = e.trimestral.linhas.dre.find((l) => /^Atribuído a(os)? Sócios da Empresa Controladora/i.test(l.d) && l.v.at(-1));
    if (!linha) continue;
    conferidos++;
    assert.equal(e.trimestral.valores.lucro.at(-1), linha.v.at(-1), e.nome);
  }
  assert.ok(conferidos > 150, String(conferidos));
});

test("ativo total é igual a passivo total em quase todas as empresas", () => {
  const erradas = todas.filter((e) => {
    const total = (l) => e.trimestral.linhas[l].find((x) => x.c === (l === "ativo" ? "1" : "2"))?.v.at(-1);
    return Math.abs(total("ativo") - total("passivo")) > 2;
  });
  assert.ok(erradas.length <= 3, erradas.map((e) => e.nome).join(", "));
});

test("soma dos quatro trimestres fecha com o ano", () => {
  let conferidos = 0;
  for (const e of todas) {
    for (const [i, d] of (e.anual?.datas ?? []).entries()) {
      const k = e.trimestral.datas.indexOf(d);
      const soma = e.trimestral.valores.receita12[k];
      const ano = e.anual.valores.receita[i];
      if (soma == null || ano == null) continue;
      conferidos++;
      if (Math.abs(soma - ano) > Math.abs(ano) * 0.05) divergentes.push(`${e.nome} ${d}`);
    }
  }
  assert.ok(conferidos > 1000);
  assert.ok(divergentes.length < conferidos * 0.03, `${divergentes.length}/${conferidos}: ${divergentes.slice(0, 10).join("; ")}`);
});
const divergentes = [];

test("EBITDA nunca sai igual ao EBIT por falta de depreciação", () => {
  for (const e of todas.filter((x) => x.tipo === "geral")) {
    const { ebit, ebitda } = e.trimestral.valores;
    ebitda.forEach((x, i) => assert.ok(x == null || x !== ebit[i] || Math.abs(x) < 5000, `${e.nome} ${e.trimestral.datas[i]}`));
  }
});

test("empresas grandes têm código e indicadores", () => {
  for (const t of ["PETR4", "VALE3", "ITUB4", "BBAS3", "SANB11", "TIMS3", "BPAC11", "CSNA3", "ABEV3"]) {
    const e = indice.find((x) => x.tickers.includes(t));
    assert.ok(e, `${t} ausente`);
    assert.ok(e.lucro12 != null && e.roe != null, `${t} sem indicadores`);
  }
});

test("valor de mercado e múltiplos são plausíveis", (t) => {
  if (!indice.some((e) => e.preco)) return t.skip("B3 indisponível nesta execução");
  assert.ok(indice.filter((e) => e.preco).length > 230);
  assert.ok(indice.filter((e) => e.valorMercado).length > 200);
  for (const e of indice) if (e.valorMercado) assert.ok(e.valorMercado < 2e9, `${e.nome}: ${e.valorMercado}`);
  for (const tk of ["ITUB4", "PETR4", "VALE3", "ABEV3", "BBAS3", "WEGE3"]) {
    const e = indice.find((x) => x.tickers.includes(tk));
    assert.ok(e.valorMercado > 5e7 && e.precoVp > 0.2 && e.precoVp < 30, `${tk}: ${e.valorMercado} ${e.precoVp}`);
  }
});

test("histórico do BB sai ajustado pelo desdobramento de 2024", (t) => {
  const h = porTicker("BBAS3").cotacao?.historico;
  if (!h) return t.skip("histórico de preços indisponível nesta execução");
  assert.equal(h.find((p) => p.data === "2023-12-28").preco, 27.7);
  assert.ok(h.filter((p) => p.data > "2021-12-24" && p.data < "2026-12-24").every((p) => p.preco < 30));
});

test("histórico de 10 anos não tem saltos de desdobramento esquecido", () => {
  for (const t of ["ITUB4", "BBAS3", "BBDC4", "SANB11"]) {
    const h = porTicker(t).cotacao?.historico ?? [];
    h.slice(1).forEach((p, i) => assert.ok(p.preco / h[i].preco > 0.55 && p.preco / h[i].preco < 1.6, `${t} ${p.data}: ${h[i].preco} -> ${p.preco}`));
  }
});

test("balanços anuais do Itaú vão de 2016 em diante", () => {
  const { datas, valores } = porTicker("ITUB4").anual;
  assert.equal(datas[0], "2016-12-31");
  assert.ok(valores.lucro.every((x) => x > 0));
});

test("perdas com crédito do Itaú não têm buraco no 4T25", () => {
  const { datas, valores } = porTicker("ITUB4").trimestral;
  assert.equal(valores.perdasCredito[datas.indexOf("2025-12-31")], 7707000);
  assert.equal(valores.perdasCredito[datas.indexOf("2026-09-30")], 8434000);
});

test("proventos, Basileia e fatos do Itaú conferem com as fontes", (t) => {
  const e = porTicker("ITUB4");
  assert.equal(e.anual.valores.proventos[e.anual.datas.indexOf("2025-12-31")], 48299000);
  if (e.trimestral.razoes.basileia) assert.equal(e.trimestral.razoes.basileia[e.trimestral.datas.indexOf("2026-09-30")], 0.1545);
  else t.diagnostic("IF.data indisponível nesta execução");
  if (e.trimestral.razoes.inadimplencia) assert.equal(e.trimestral.razoes.inadimplencia[e.trimestral.datas.indexOf("2026-09-30")], 0.0235);
  for (const f of e.fatos) assert.match(f.link, /^https:\/\/www\.rad\.cvm\.gov\.br\//);
});

test("Bradesco: juros de dívida não entram nos proventos", () => {
  const { datas, valores } = porTicker("BBDC4").anual;
  assert.equal(valores.proventos[datas.indexOf("2025-12-31")], 11834032);
});

test("dividend yield e volume dos quatro bancos", () => {
  for (const t of ["ITUB4", "BBAS3", "BBDC4", "SANB11"]) {
    const c = porTicker(t).cotacao;
    if (!c?.historico) continue; // a B3 pode ter falhado
    assert.ok(Object.keys(c.volumes.dia).length > 60 && Object.keys(c.volumes.mes).length > 119, t);
    assert.ok(c.historico.filter((p) => p.data > c.historico.at(-60).data).every((p) => c.volumes.dia[p.data] > 0 || p.data === c.data), t);
    if (!c.dividendos) continue;
    assert.ok(Math.abs(c.dividendos.porAcao / c.preco - c.dividendos.rendimento) < 1e-3, t);
    assert.ok(c.dividendos.rendimento >= 0 && c.dividendos.rendimento < 0.4, t);
  }
});

test("P/L e P/VP por ano dos quatro bancos conferem com preço, ações e balanço", () => {
  for (const t of ["ITUB4", "BBAS3", "BBDC4", "SANB11"]) {
    const { cotacao: c, anual } = porTicker(t);
    if (!c?.historico) continue; // a B3 pode ter falhado
    assert.equal(c.multiplos[0].balanco, "2020-12-31", t);
    assert.equal(c.multiplos.at(-1).balanco, anual.datas.at(-1), t);
    // Ações implícitas, na base de hoje: um salto seria desdobramento contado duas vezes ou esquecido.
    // Só até 2025: em 2026, a ITUB3 passou a valer mais que a ITUB4, e isso também muda a conta.
    const acoes = c.multiplos.filter((m) => m.balanco < "2026").map((m) => {
      assert.match(m.pregao, /-12-(2[7-9]|3[01])$/, t);
      const i = anual.datas.indexOf(m.balanco);
      const valor = m.precoVp * anual.valores.plControl[i];
      assert.ok(Math.abs(valor / anual.valores.lucro[i] / m.precoLucro - 1) < 0.03, `${t} ${m.balanco}`);
      return valor / c.historico.find((p) => p.data === m.pregao).preco;
    });
    acoes.slice(1).forEach((n, i) => assert.ok(Math.abs(n / acoes[i] - 1) < 0.06, `${t}: ${acoes.map(Math.round)}`));
  }
});

test("comparação dos quatro bancos repete os números da página de cada um", (t) => {
  const bancos = ["ITUB4", "BBAS3", "BBDC4", "SANB11"].map(porTicker);
  for (const e of bancos) {
    const { pares } = e;
    const i = pares.empresas.findIndex((x) => x.id === e.id);
    assert.equal(pares.empresas.length, 4);
    const k = e.trimestral.datas.indexOf(pares.medidas.roe.data);
    for (const m of ["roe", "basileia", "inadimplencia"]) {
      if (!pares.medidas[m]) { t.diagnostic(`${m} indisponível nesta execução`); continue; }
      assert.equal(pares.medidas[m].valores[i], e.trimestral.razoes[m][e.trimestral.datas.indexOf(pares.medidas[m].data)], `${e.nome} ${m}`);
    }
    assert.ok(k >= 0);
    if (!e.cotacao) continue; // a B3 pode ter falhado
    assert.equal(pares.empresas[i].ticker, e.cotacao.principal);
    assert.equal(pares.medidas.precoLucro.valores[i], e.cotacao.precoLucro);
    assert.equal(pares.medidas.precoVp.valores[i], e.cotacao.precoVp);
  }
});

test("toda empresa de pares.json tem a comparação do seu grupo, com os números da própria página", () => {
  const grupos = Object.values(JSON.parse(readFileSync(new URL("../scripts/pares.json", import.meta.url), "utf8")));
  assert.equal(todas.filter((e) => e.pares).length, grupos.flatMap((g) => g.empresas).length);
  for (const g of grupos) g.empresas.forEach(([id, nome], i) => {
    const e = todas.find((x) => String(x.id) === id);
    assert.equal(e.pares.titulo, g.titulo, nome);
    assert.equal(e.pares.empresas.length, g.empresas.length, nome);
    if (!e.cotacao) return; // a B3 pode ter falhado
    assert.equal(e.pares.empresas[i].ticker, e.cotacao.principal);
    for (const m of ["precoLucro", "precoVp"]) assert.equal(e.pares.medidas[m].valores[i], e.cotacao[m], `${nome} ${m}`);
  });
});

test("elétricas: histórico, volume e múltiplos sem evento contado duas vezes nem esquecido", () => {
  for (const t of ["CMIG4", "CPLE3", "CPFE3", "TAEE11", "ISAE4", "ALUP11", "EQTL3", "ENGI11", "AXIA3", "EGIE3", "AURE3", "ENEV3"]) {
    const { cotacao: c, anual } = porTicker(t);
    if (!c?.historico) continue; // a B3 pode ter falhado
    // Os extremos de um mês são reais: queda de 36% na Cemig (março de 2020) e altas de 54% na Cemig (outubro de 2018) e na Eletrobras (janeiro de 2019).
    c.historico.slice(1).forEach((p, i) => { const r = p.preco / c.historico[i].preco; assert.ok(r > 0.6 && r < 1.6, `${t} ${p.data}: ${r}`); });
    assert.ok(Object.keys(c.volumes.dia).length > 60, t);
    // Ações implícitas, na base de hoje. Emissões de verdade chegam a 47% (Eletrobras, na privatização de 2022).
    const acoes = c.multiplos.filter((m) => m.precoVp != null).map((m) => (m.precoVp * anual.valores.plControl[anual.datas.indexOf(m.balanco)]) / c.historico.find((p) => p.data === m.pregao).preco);
    acoes.slice(1).forEach((n, i) => assert.ok(n / acoes[i] > 0.85 && n / acoes[i] < 1.5, `${t}: ${acoes.map(Math.round)}`));
  }
});
