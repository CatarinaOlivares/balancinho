import { grafico } from "./grafico.js";
import { abreviado, el, multiplo, pct, reais, periodo, variacao, vezes } from "./formato.js";
import { TERMOS, termo, termoDaConta } from "./termos.js";

const $ = (s) => document.querySelector(s);
const tela = $("#tela");
const semAcento = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const chave = (e) => e.tickers[0] ?? e.id;

// ---------- Favoritas (ficam só neste navegador) ----------
const favoritas = new Set((() => {
  try { return JSON.parse(localStorage.getItem("favoritas")) ?? []; } catch { return []; }
})());
function alternarFavorita(id) {
  favoritas.has(id) ? favoritas.delete(id) : favoritas.add(id);
  try { localStorage.setItem("favoritas", JSON.stringify([...favoritas])); } catch { /* navegação privada */ }
}

const pegar = async (caminho) => {
  const r = await fetch(caminho);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};
const pronto = pegar("dados/indice.json").then((d) => {
  d.empresas.forEach((e) => (e.busca = semAcento(`${e.tickers.join(" ")} ${e.nome}`)));
  $("#gerado").textContent = `, atualizados em ${d.geradoEm.split("-").reverse().join("/")}`;
  return d.empresas;
});

// ---------- Busca ----------
const campo = $("#busca");
const lista = $("#sugestoes");
let achadas = [];
let marcada = 0;
function fecharBusca() { lista.hidden = true; campo.setAttribute("aria-expanded", "false"); campo.removeAttribute("aria-activedescendant"); }
function abrir(e) { campo.value = ""; fecharBusca(); location.hash = `#/${chave(e)}`; }
function pintarBusca() {
  lista.replaceChildren(...achadas.map((e, i) => {
    const li = el("li", { role: "option", id: `op${i}`, "aria-selected": String(i === marcada) }, el("b", {}, e.tickers[0] ?? "–"), e.nome);
    li.addEventListener("pointerdown", (ev) => { ev.preventDefault(); abrir(e); });
    return li;
  }));
  if (!achadas.length) lista.append(el("li", { class: "sec" }, "Nenhuma empresa encontrada"));
  lista.hidden = false;
  campo.setAttribute("aria-expanded", "true");
  if (achadas.length) campo.setAttribute("aria-activedescendant", `op${marcada}`);
}
campo.addEventListener("input", async () => {
  const q = semAcento(campo.value.trim());
  if (!q) return fecharBusca();
  const todas = await pronto;
  const nota = (e) => (e.busca.startsWith(q) ? 0 : e.busca.includes(` ${q}`) ? 1 : 2);
  achadas = todas.filter((e) => e.busca.includes(q)).sort((a, b) => nota(a) - nota(b)).slice(0, 8);
  marcada = 0;
  pintarBusca();
});
campo.addEventListener("keydown", (ev) => {
  if (lista.hidden) return;
  if (ev.key === "Escape") return fecharBusca();
  if (!achadas.length) return;
  if (ev.key === "Enter") abrir(achadas[marcada]);
  else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
    ev.preventDefault();
    marcada = (marcada + (ev.key === "ArrowDown" ? 1 : -1) + achadas.length) % achadas.length;
    pintarBusca();
  }
});
campo.addEventListener("blur", fecharBusca);

// ---------- Glossário ----------
const explica = $("#explica");
explica.addEventListener("click", (ev) => ev.target === explica && explica.close());
function explicar(t) {
  const fechar = el("button", { class: "botao" }, "Fechar");
  fechar.addEventListener("click", () => explica.close());
  const todos = el("a", { href: "#/glossario" }, "Ver glossário completo");
  todos.addEventListener("click", () => explica.close());
  explica.replaceChildren(...[el("h3", { id: "explica-nome" }, t.nome), el("p", {}, t.texto), t.extra ? el("p", { class: "sec" }, t.extra) : null,
    el("div", { class: "filtros" }, todos, fechar)].filter(Boolean));
  explica.showModal();
}
/** Texto que abre a explicação do termo ao toque; vira texto comum se não houver verbete. */
function comTermo(texto, t) {
  if (!t) return texto;
  const b = el("button", { class: "termo", type: "button", title: "O que é isso?" }, texto);
  b.addEventListener("click", () => explicar(t));
  return b;
}

function glossario() {
  document.title = "Glossário – Balancinho";
  const procura = el("input", { type: "search", placeholder: "Filtrar termos", "aria-label": "Filtrar termos" });
  const area = el("div");
  const pintar = () => {
    const q = semAcento(procura.value.trim());
    const achados = TERMOS.filter((t) => semAcento(`${t.nome} ${t.texto}`).includes(q));
    area.replaceChildren(...[...new Set(achados.map((t) => t.grupo))].flatMap((g) => [el("h2", {}, g),
      el("div", { class: "verbetes" }, ...achados.filter((t) => t.grupo === g).map((t) => el("div", { class: "carta" },
        el("h3", {}, t.nome), el("p", {}, t.texto), t.extra ? el("p", { class: "sec" }, t.extra) : null)))]));
    if (!achados.length) area.append(el("p", { class: "aviso" }, "Nenhum termo encontrado."));
  };
  procura.addEventListener("input", pintar);
  tela.replaceChildren(el("h1", {}, "Glossário"), el("p", { class: "sec" }, "Os termos contábeis que aparecem no site, em português claro."), el("div", { class: "procura" }, procura), area);
  pintar();
}

// ---------- Página inicial ----------
const COLUNAS = [
  ["Empresa", "nome", null, ""],
  ["Cotação", "preco", reais, "Último preço de fechamento da ação mais negociada"],
  ["P/L", "precoLucro", multiplo, "Valor de mercado sobre o lucro de 12 meses"],
  ["P/VP", "precoVp", multiplo, "Valor de mercado sobre o patrimônio dos sócios"],
  ["Balanço", "data", periodo, "Último balanço entregue"],
  ["Receita 12m", "receita12", abreviado, "Tudo que a empresa vendeu em 12 meses"],
  ["Receita, 1 ano", "crescReceita", (v) => variacao(v), "Receita do trimestre comparada com o mesmo trimestre do ano anterior"],
  ["Lucro 12m", "lucro12", abreviado, "Lucro líquido dos últimos 12 meses"],
  ["Margem líq. 12m", "margemLiquida", pct, "Quanto da receita virou lucro"],
  ["ROE", "roe", pct, "Lucro de 12 meses sobre o patrimônio dos sócios"],
  ["Dív. líq./EBITDA", "dividaEbitda", vezes, "Anos de geração operacional para pagar a dívida líquida"],
];
const filtro = { setor: "", favoritas: false, ordem: "receita12", desc: true, limite: 50 };

function inicio(todas) {
  document.title = "Balancinho";
  const setores = [...new Set(todas.map((e) => e.setor))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const seletor = el("select", { "aria-label": "Setor" }, el("option", { value: "" }, "Todos os setores"), ...setores.map((s) => el("option", { value: s }, s)));
  seletor.value = filtro.setor;
  const soFav = el("button", { class: "botao", "aria-pressed": String(filtro.favoritas) }, "★ Favoritas");
  const conta = el("span", { class: "sec", role: "status" });
  const area = el("div");
  const pintar = () => {
    const { ordem, desc } = filtro;
    const linhas = todas
      .filter((e) => (!filtro.setor || e.setor === filtro.setor) && (!filtro.favoritas || favoritas.has(e.id)))
      .sort((a, b) => {
        if (a[ordem] == null || b[ordem] == null) return (a[ordem] == null) - (b[ordem] == null);
        const c = typeof a[ordem] === "string" ? a[ordem].localeCompare(b[ordem], "pt-BR") : a[ordem] - b[ordem];
        return desc ? -c : c;
      });
    conta.textContent = `${linhas.length} ${linhas.length === 1 ? "empresa" : "empresas"}`;
    if (!linhas.length) {
      area.replaceChildren(el("p", { class: "aviso" }, filtro.favoritas ? "Nenhuma favorita aqui. Abra uma empresa e toque em ☆ Favoritar." : "Nenhuma empresa neste filtro."));
      return;
    }
    const cab = COLUNAS.map(([nome, k, , ajuda]) => {
      const b = el("button", { title: ajuda }, nome + (ordem === k ? (desc ? " ↓" : " ↑") : ""));
      b.addEventListener("click", () => {
        if (filtro.ordem === k) filtro.desc = !filtro.desc;
        else Object.assign(filtro, { ordem: k, desc: k !== "nome" });
        pintar();
        area.querySelectorAll("thead button")[COLUNAS.findIndex((c) => c[1] === k)].focus();
      });
      return el("th", { scope: "col", "aria-sort": ordem === k ? (desc ? "descending" : "ascending") : "none" }, b);
    });
    const corpo = linhas.slice(0, filtro.limite).map((e) => el("tr", {},
      el("td", {}, el("a", { class: "emp", href: `#/${chave(e)}`, title: e.nome }, el("b", {}, e.tickers.join(" · ") || "Sem código"), el("span", {}, e.nome))),
      ...COLUNAS.slice(1).map(([, k, f]) => el("td", {}, e[k] == null ? "–" : f(e[k])))));
    const rolagem = area.firstElementChild?.scrollLeft ?? 0;
    area.replaceChildren(el("div", { class: "rola" }, el("table", {}, el("thead", {}, el("tr", {}, ...cab)), el("tbody", {}, ...corpo))));
    area.firstElementChild.scrollLeft = rolagem;
    if (linhas.length > filtro.limite) {
      const mais = el("button", { class: "botao", style: "margin-top:12px" }, "Mostrar mais");
      mais.addEventListener("click", () => { filtro.limite += 100; pintar(); });
      area.append(mais);
    }
  };
  seletor.addEventListener("change", () => { filtro.setor = seletor.value; pintar(); });
  soFav.addEventListener("click", () => { filtro.favoritas = !filtro.favoritas; soFav.setAttribute("aria-pressed", String(filtro.favoritas)); pintar(); });
  tela.replaceChildren(el("h1", {}, "Balanços das empresas da bolsa"),
    el("p", { class: "sec" }, "Busque uma empresa ou clique em uma coluna para ordenar."),
    el("div", { class: "filtros" }, seletor, soFav, conta), area);
  pintar();
}

// ---------- Página da empresa ----------
const estado = { visao: "trimestral", tabela: "dre" };

function crescimento(novo, velho) {
  return novo == null || velho == null || velho <= 0 ? null : novo / velho - 1;
}

/** Frases em português claro com o que mudou. Só descreve os números, não opina sobre a ação. */
function resumir(d, i, j, anual) {
  const v = d.valores;
  const frases = [];
  const dizer = (tom, texto) => frases.push([tom, texto]);
  const quando = anual ? "no ano anterior" : "um ano antes";
  const rec = crescimento(v.receita[i], v.receita[j]);
  if (rec != null) {
    dizer(rec >= 0 ? 1 : -1, `A receita ${rec >= 0 ? "cresceu" : "caiu"} ${pct(Math.abs(rec))}: ${abreviado(v.receita[i])}, contra ${abreviado(v.receita[j])} ${quando}.`);
  }
  const [l, l0] = [v.lucro[i], v.lucro[j]];
  if (l != null && l0 != null) {
    if (l >= 0 && l0 < 0) dizer(1, `Saiu de prejuízo de ${abreviado(-l0)} para lucro de ${abreviado(l)}.`);
    else if (l < 0 && l0 >= 0) dizer(-1, `Saiu de lucro de ${abreviado(l0)} para prejuízo de ${abreviado(-l)}.`);
    else if (l < 0) dizer(l > l0 ? 1 : -1, `Teve prejuízo de ${abreviado(-l)}, ${l > l0 ? "menor" : "maior"} que o de ${abreviado(-l0)} ${quando}.`);
    else if (l0 > 0) dizer(l >= l0 ? 1 : -1, `O lucro ${l >= l0 ? "cresceu" : "caiu"} ${pct(Math.abs(l / l0 - 1))}: ${abreviado(l)}, contra ${abreviado(l0)} ${quando}.`);
  }
  const dl = v.dividaLiquida?.[i];
  if (dl != null) {
    const r = d.razoes.dividaEbitda[i];
    if (dl <= 0) dizer(1, `Tem mais caixa do que dívida: sobram ${abreviado(-dl)}.`);
    else if (r != null) dizer(0, `Deve ${abreviado(dl)} além do que tem em caixa, o equivalente a ${vezes(r)} o EBITDA de 12 meses.`);
    else dizer(0, `Deve ${abreviado(dl)} além do que tem em caixa.`);
  }
  if (d.tipo === "geral" && v.fco[i] != null) {
    dizer(v.fco[i] >= 0 ? 1 : -1, v.fco[i] >= 0 ? `A operação gerou ${abreviado(v.fco[i])} de caixa.` : `A operação consumiu ${abreviado(-v.fco[i])} de caixa.`);
  }
  if (v.plControl[i] != null && v.plControl[i] <= 0) dizer(-1, "O patrimônio líquido está negativo: as dívidas e obrigações superam os bens.");
  return frases;
}

function blocos(d, i, j, anual) {
  const v = d.valores, r = d.razoes, per = anual ? "ano anterior" : periodo(d.datas[j]);
  const em100 = (x, o) => (x == null ? "" : `De cada R$ 100 vendidos, ${o} ${x >= 0 ? "" : "–"}R$ ${Math.abs(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`);
  const lista = [
    ["Receita", abreviado, v.receita, "Tudo que a empresa vendeu no período", 1, "receita"],
    ["EBITDA", abreviado, v.ebitda, "Lucro da operação antes de juros, impostos e depreciação", 1, "ebitda"],
    ["Lucro líquido", abreviado, v.lucro, "O que sobrou para os sócios", 1, "lucro-liquido"],
    ["Margem líquida", pct, r.margemLiquida, em100(r.margemLiquida[i], "sobraram"), 1, "margem"],
    ["ROE (12 meses)", pct, r.roe, "Lucro de 12 meses sobre o patrimônio dos sócios", 1, "roe"],
    ["Dívida líquida / EBITDA", vezes, r.dividaEbitda, "Anos de EBITDA para pagar a dívida, já descontado o caixa. Negativo: há mais caixa que dívida", -1, "divida-ebitda"],
    ["Liquidez corrente", multiplo, r.liquidez, "Acima de 1, os recursos de curto prazo cobrem as contas de curto prazo", 1, "liquidez"],
    ["Patrimônio líquido", abreviado, v.pl, "O que sobra dos bens depois de pagar todas as obrigações", 1, "patrimonio-liquido"],
  ];
  return lista.filter(([, , s]) => s?.some((x) => x != null)).map(([nome, f, s, frase, bomSubir, idTermo]) => {
    const [a, b] = [s[i], s[j]];
    let delta = null;
    if (a != null && b != null) {
      const dif = a - b;
      const texto = f === pct ? `${Math.abs(dif * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} p.p.`
        : f === abreviado ? (b > 0 && a > 0 ? pct(Math.abs(a / b - 1)) : `era ${f(b)}`) : `era ${f(b)}`;
      const classe = dif === 0 ? "" : dif * bomSubir > 0 ? "bom" : "ruim";
      delta = el("div", { class: "delta" }, el("span", { class: classe }, `${dif > 0 ? "▲" : dif < 0 ? "▼" : "="} ${texto}`), el("span", { class: "sec" }, ` vs. ${per}`));
    }
    return el("div", { class: "bloco" }, el("div", { class: "sec" }, comTermo(nome, termo(idTermo))), el("div", { class: "valor" }, a == null ? "–" : f(a)), delta, el("p", { class: "sec" }, frase));
  });
}

function precos(e) {
  const c = e.cotacao;
  if (!c) return [];
  const dia = (x) => x.split("-").reverse().join("/");
  const semMultiplo = e.tickers.some((t) => /3[1-9]$/.test(t)) ? "Não calculado para BDR" : "Sem dados suficientes para calcular";
  const v = e.trimestral.valores;
  const bloco = (nome, id, valor, frase) => el("div", { class: "bloco" }, el("div", { class: "sec" }, comTermo(nome, termo(id))), el("div", { class: "valor" }, valor), el("p", { class: "sec" }, frase));
  const outras = c.precos.slice(1).map((p) => `${p.t} ${reais(p.preco)}`).join(" · ");
  return [el("h2", {}, "Preço da ação"), el("div", { class: "blocos" },
    bloco(`Cotação ${c.principal}`, "cotacao", reais(c.preco), `Fechamento de ${dia(c.data)}${outras ? `. ${outras}` : ""}`),
    bloco("Valor de mercado", "valor-mercado", c.valorMercado == null ? "–" : abreviado(c.valorMercado), c.valorMercado == null ? semMultiplo : "Quanto a bolsa avalia que a empresa toda vale"),
    bloco("P/L", "pl", c.precoLucro == null ? "–" : multiplo(c.precoLucro), c.precoLucro != null ? "Anos de lucro atual equivalentes ao preço" : c.valorMercado != null && v.lucro12.at(-1) <= 0 ? "Não existe: houve prejuízo em 12 meses" : semMultiplo),
    bloco("P/VP", "pvp", c.precoVp == null ? "–" : multiplo(c.precoVp), c.precoVp != null ? `Para cada R$ 1 de patrimônio, a bolsa paga ${reais(c.precoVp)}` : c.valorMercado != null ? "Não existe: o patrimônio está negativo" : semMultiplo))];
}

function graficos(d, n, anual) {
  const corta = (s) => s?.slice(-n);
  const rotulos = corta(d.datas).map((x) => periodo(x, anual));
  const v = d.valores, r = d.razoes;
  const itens = [
    { titulo: "Receita", termo: "receita", tipo: "barra", f: abreviado, series: [["Receita", v.receita]] },
    { titulo: "Lucro líquido", termo: "lucro-liquido", tipo: "barra", f: abreviado, series: [["Lucro líquido", v.lucro]] },
  ];
  if (d.tipo === "geral") {
    itens.push(
      { titulo: "Margens", termo: "margem", sub: "Quanto da receita vira resultado", tipo: "linha", f: pct, series: [["EBITDA", r.margemEbitda], ["Líquida", r.margemLiquida]] },
      { titulo: "Dívida e caixa", termo: "divida-bruta", tipo: "barra", f: abreviado, series: [["Dívida bruta", v.divida], ["Caixa e aplicações", v.caixa]] },
      { titulo: "Caixa gerado pela operação", termo: "caixa-operacional", tipo: "barra", f: abreviado, series: [["Caixa da operação", v.fco]] });
  }
  itens.push({ titulo: "ROE", termo: "roe", sub: "Lucro de 12 meses sobre o patrimônio dos sócios", tipo: "linha", f: pct, series: [["ROE", r.roe]] });
  if (d.tipo !== "geral") itens.push({ titulo: "Patrimônio líquido", termo: "patrimonio-liquido", tipo: "barra", f: abreviado, series: [["Patrimônio líquido", v.pl]] });
  return itens
    .map((g) => ({ ...g, cabeca: comTermo(g.titulo, termo(g.termo)), rotulos, series: g.series.map(([nome, s], k) => ({ nome, valores: corta(s), cor: `var(--s${k + 1})` })) }))
    .filter((g) => g.series.some((s) => s.valores.some((x) => x != null)))
    .map(grafico);
}

function composicao(d, i, qual, titulo, sub) {
  const linhas = d.linhas[qual];
  const total = linhas.find((l) => /^\d$/.test(l.c))?.v[i];
  if (!total) return null;
  // Abre o 1º nível no 2º, menos o patrimônio líquido, que se lê melhor inteiro.
  const partes = [];
  for (const g of linhas.filter((l) => /^\d\.\d\d$/.test(l.c) && l.v[i])) {
    const filhos = linhas.filter((l) => l.c.startsWith(`${g.c}.`) && l.v[i] > 0);
    const soma = filhos.reduce((a, f) => a + f.v[i], 0);
    const abre = !/^Patrimônio/i.test(g.d) && filhos.length && Math.abs(soma - g.v[i]) < Math.abs(g.v[i]) * 0.02;
    const prazo = /^(Ativo|Passivo) Não Circulante/i.test(g.d) ? " (longo prazo)" : /Circulante/i.test(g.d) ? " (curto prazo)" : "";
    for (const f of abre ? filhos : [g]) partes.push([f.d + (abre && prazo && qual === "passivo" ? prazo : ""), f.v[i], f.d]);
  }
  partes.sort((a, b) => b[1] - a[1]);
  const maiores = partes.slice(0, 6);
  const resto = total - maiores.reduce((a, [, x]) => a + x, 0);
  if (Math.abs(resto) > total * 0.001) maiores.push(["Demais itens", resto]);
  return el("div", { class: "carta" }, el("h3", {}, `${titulo}: ${abreviado(total)}`), el("p", { class: "sec" }, sub),
    el("div", { class: "partes" }, ...maiores.map(([nome, x, conta]) => el("div", { class: "parte" },
      el("div", {}, el("span", {}, comTermo(nome, conta && termoDaConta(conta))), el("span", {}, `${abreviado(x)} · ${pct(x / total)}`)),
      el("div", { class: "trilho" }, el("i", { style: `width:${Math.max(0, Math.min(100, (x / total) * 100))}%` }))))));
}

function tabela(d, anual) {
  const n = Math.min(d.datas.length, 6);
  const ini = d.datas.length - n;
  const linhas = d.linhas[estado.tabela].filter((l) => l.v.slice(ini).some((x) => x));
  return el("div", { class: "rola" }, el("table", {},
    el("thead", {}, el("tr", {}, el("th", { scope: "col" }, "R$ milhões"), ...d.datas.slice(ini).reverse().map((x) => el("th", { scope: "col" }, periodo(x, anual))))),
    el("tbody", {}, ...linhas.map((l) => el("tr", { class: l.c.length <= 4 ? "n1" : "n3" },
      el("td", { class: "conta" }, comTermo(l.d, termoDaConta(l.d))),
      ...l.v.slice(ini).reverse().map((x) => el("td", {}, x == null ? "–" : (x / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }))))))));
}

function grupoBotoes(rotulo, opcoes, atual, aoEscolher) {
  return el("div", { class: "grupo", role: "group", "aria-label": rotulo }, ...opcoes.map(([id, nome]) => {
    const b = el("button", { class: "botao", "aria-pressed": String(id === atual) }, nome);
    b.addEventListener("click", () => aoEscolher(id));
    return b;
  }));
}

function paginaEmpresa(e) {
  document.title = `${chave(e)} – Balancinho`;
  const anual = estado.visao === "anual" && !!e.anual;
  const d = { ...(anual ? e.anual : e.trimestral), tipo: e.tipo };
  const i = d.datas.length - 1;
  const j = d.datas.indexOf(`${+d.datas[i].slice(0, 4) - 1}${d.datas[i].slice(4)}`.replace("02-29", "02-28"));
  const pintar = () => { const y = scrollY; paginaEmpresa(e); scrollTo(0, y); };

  const fav = el("button", { class: "botao", "aria-pressed": String(favoritas.has(e.id)) }, favoritas.has(e.id) ? "★ Favorita" : "☆ Favoritar");
  fav.addEventListener("click", () => { alternarFavorita(e.id); pintar(); });
  const visoes = [["trimestral", "Trimestral"], ...(e.anual ? [["anual", "Anual"]] : [])];
  const data = (x) => x.split("-").reverse().join("/");
  const frases = resumir(d, i, j, anual);

  const areaTabela = el("div");
  const pintarTabela = () => areaTabela.replaceChildren(
    el("div", { class: "filtros" }, grupoBotoes("Demonstração", [["dre", "Resultado"], ["ativo", "Ativo"], ["passivo", "Passivo"]], estado.tabela, (t) => { estado.tabela = t; pintarTabela(); })),
    tabela(d, anual));
  pintarTabela();

  tela.replaceChildren(...[
    el("div", { class: "cabeca" },
      el("div", {}, el("h1", {}, e.tickers.join(" · ") || e.nome), e.tickers.length ? el("p", {}, e.nome) : null,
        el("p", { class: "sec" }, `${e.setor} · ${e.consolidado ? "Balanço consolidado" : "Balanço individual"}${e.entregue ? ` · Último entregue em ${data(e.entregue)}` : ""}`)),
      el("div", { class: "acoes" }, grupoBotoes("Período", visoes, anual ? "anual" : "trimestral", (x) => { estado.visao = x; pintar(); }), fav,
        /^https:\/\/www\.rad\.cvm\.gov\.br\//.test(e.documento ?? "") ? el("a", { class: "botao", href: e.documento, target: "_blank", rel: "noopener", style: "text-decoration:none" }, "Baixar da CVM") : null)),
    frases.length ? el("section", { class: "resumo" }, el("h3", {}, `${periodo(d.datas[i], anual)} em resumo`),
      el("ul", {}, ...frases.map(([tom, t]) => el("li", {}, el("span", { class: tom > 0 ? "bom" : tom < 0 ? "ruim" : "sec", "aria-hidden": "true" }, tom > 0 ? "▲" : tom < 0 ? "▼" : "•"), el("span", {}, t))))) : null,
    ...precos(e),
    el("h2", {}, `Principais números, ${periodo(d.datas[i], anual)}`),
    el("div", { class: "blocos" }, ...blocos(d, i, j, anual)),
    el("h2", {}, "Evolução"),
    el("div", { class: "cartas" }, ...graficos(d, anual ? 5 : 12, anual)),
    el("h2", {}, `O balanço em ${data(d.datas[i])}`),
    el("div", { class: "cartas" }, composicao(d, i, "ativo", "O que a empresa tem", "Ativo: bens, dinheiro e valores a receber"),
      composicao(d, i, "passivo", "De onde veio o dinheiro", "Passivo: dívidas, obrigações e capital dos sócios")),
    el("h2", {}, "Demonstrações completas"), areaTabela,
    el("details", { class: "notas" }, el("summary", {}, "Como os números são calculados"), el("ul", {},
      el("li", {}, "As empresas não publicam o 4º trimestre separado. Ele é o resultado do ano menos os nove primeiros meses, então pode incluir ajustes de meses anteriores."),
      el("li", {}, "3T26 é o trimestre encerrado em setembro de 2026, mesmo para empresas cujo ano fiscal não começa em janeiro."),
      el("li", {}, "EBITDA é o resultado antes de juros e impostos, mais a depreciação e amortização informadas na Demonstração do Valor Adicionado ou, na falta dela, no fluxo de caixa. A empresa pode divulgar um EBITDA ajustado diferente."),
      el("li", {}, "Dívida soma empréstimos, financiamentos e debêntures. Arrendamentos só entram quando a empresa os informa nessas contas."),
      el("li", {}, "A cotação é o último fechamento publicado pela B3. O valor de mercado usa o número de ações do último balanço, então desdobramentos, grupamentos ou emissões feitos depois dele distorcem P/L e P/VP até o balanço seguinte."),
      el("li", {}, "Bancos e seguradoras não têm EBITDA nem dívida líquida, porque essas medidas não fazem sentido para eles."),
      el("li", {}, "O traço (–) indica que a empresa não informou o dado ou que a conta não se aplica."))),
  ].filter(Boolean));
}

// ---------- Rotas ----------
let pedido = 0;
async function rotear(ev) {
  const meu = ++pedido;
  const id = decodeURIComponent(location.hash.replace(/^#\/?/, "")).toUpperCase();
  try {
    const todas = await pronto;
    if (id === "GLOSSARIO") { if (meu === pedido) glossario(); }
    else if (!id) { if (meu === pedido) inicio(todas); }
    else {
      const achada = todas.find((e) => e.tickers.includes(id) || e.id === id);
      const dados = achada && await pegar(`dados/empresas/${achada.id}.json`);
      if (meu !== pedido) return;
      if (dados) { estado.visao = "trimestral"; estado.tabela = "dre"; paginaEmpresa(dados); }
      else tela.replaceChildren(el("p", { class: "aviso" }, `Não encontrei "${id}". Tente buscar pelo nome da empresa.`));
    }
  } catch {
    if (meu === pedido) tela.replaceChildren(el("p", { class: "aviso" }, "Não foi possível carregar os dados. Recarregue a página para tentar de novo."));
  }
  if (ev) { scrollTo(0, 0); tela.focus({ preventScroll: true }); }
}
addEventListener("hashchange", rotear);
rotear();
