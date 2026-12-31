import { grafico, minigrafico } from "./grafico.js";
import { abreviado, el, inicial, mesAno, multiplo, pct, pct2, reais, periodo, variacao, vezes } from "./formato.js";
import { avisoIdade, avisoNoticia, SELOS, separar, visivel, dividir } from "./fichas.js";
import { calendarioProventos, concluir, concluirMultiplo, concluirPreco, concluirProventos, DUPLAS_PARES, faixaMultiplo, inicioComparado, janelasPreco, janelasResultado, multiploNoTempo, numeros, posicaoAntes, precoLucroMedio, recortarPreco, respostaEvolucao, respostaNumeros, respostaPares, respostaRegularidade, respostaValor, resumir, resumoDupla, volumeDosPontos } from "./leitura.js";
import { TERMOS, termo, termoDaConta } from "./termos.js";
import { buscar, identificar, semAcento, termosDeBusca } from "./nomes.js";

const $ = (s) => document.querySelector(s);
const tela = $("#tela");
const chave = (e) => e.tickers[0] ?? e.id;

/** Logo servido pela brapi, sem cópia no projeto. Tenta cada código da empresa; se nenhum tiver, fica a inicial do nome. */
function logo(e) {
  const caixa = el("span", { class: "logo", "aria-hidden": "true" }, inicial(e.nome));
  const tentar = (k) => {
    if (k >= e.tickers.length) return;
    const img = el("img", { alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" });
    img.addEventListener("load", () => caixa.replaceChildren(img));
    img.addEventListener("error", () => { img.remove(); tentar(k + 1); });
    img.src = `https://icons.brapi.dev/icons/${encodeURIComponent(e.tickers[k])}.svg`;
    caixa.append(img);
  };
  tentar(0);
  return caixa;
}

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
  $("#gerado").textContent = `, atualizados em ${d.geradoEm.split("-").reverse().join("/")}`;
  return d.empresas.map(identificar).map((e) => ({ ...e, termos: termosDeBusca(e) }));
});

// Notícias e opiniões: só algumas empresas têm ficha. Sem ela, a página segue igual.
const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
const fichas = pegar("fontes/indice.json").catch(() => ({}));
async function pegarFicha(id) {
  const nome = (await fichas)[id];
  if (!nome) return null;
  const [ficha, estudos] = await Promise.all([pegar(`fontes/${nome}.json`).catch(() => null), pegar("fontes/estudos.json").catch(() => [])]);
  return visivel(ficha, LOCAL) ? { ...ficha, estudos } : null;
}

// ---------- Busca ----------
const campo = $("#busca");
const lista = $("#sugestoes");
let achadas = [];
let marcada = 0;
function fecharBusca() { lista.hidden = true; campo.setAttribute("aria-expanded", "false"); campo.removeAttribute("aria-activedescendant"); }
function abrir(e) { campo.value = ""; fecharBusca(); location.hash = `#/${chave(e)}`; }
function pintarBusca() {
  lista.replaceChildren(...achadas.map((e, i) => {
    const li = el("li", { role: "option", id: `op${i}`, "aria-selected": String(i === marcada) }, logo(e), el("b", {}, e.tickers[0] ?? "–"), el("span", {}, e.nome));
    li.addEventListener("pointerdown", (ev) => { ev.preventDefault(); abrir(e); });
    return li;
  }));
  if (!achadas.length) lista.append(el("li", { class: "sec" }, "Nenhuma empresa encontrada"));
  lista.hidden = false;
  campo.setAttribute("aria-expanded", "true");
  if (achadas.length) campo.setAttribute("aria-activedescendant", `op${marcada}`);
}
campo.addEventListener("input", async () => {
  if (!campo.value.trim()) return fecharBusca();
  const todas = await pronto;
  if (!campo.value.trim()) return fecharBusca(); // apagou enquanto a lista carregava
  achadas = buscar(todas, campo.value);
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

/**
 * Tabela larga cujos títulos acompanham a rolagem da página. A caixa que rola para o lado impede o `sticky` do próprio
 * cabeçalho, então uma cópia dele fica presa ao topo e aparece quando o original some. Leitores de tela só veem o original.
 */
function comTitulosFixos(tabela) {
  const cab = tabela.tHead;
  const copia = cab.cloneNode(true);
  const originais = [...cab.querySelectorAll("button")];
  copia.querySelectorAll("button").forEach((b, i) => { b.tabIndex = -1; b.addEventListener("click", () => originais[i].click()); });
  const janela = el("div", { class: "janela" }, el("table", {}, copia));
  const titulos = el("div", { class: "titulos", "aria-hidden": "true", hidden: "" }, janela);
  const rola = el("div", { class: "rola" }, tabela);
  const alinhar = () => {
    janela.firstElementChild.style.width = `${tabela.offsetWidth}px`;
    [...copia.rows[0].cells].forEach((c, i) => { c.style.width = `${cab.rows[0].cells[i].getBoundingClientRect().width}px`; });
    janela.scrollLeft = rola.scrollLeft;
  };
  new ResizeObserver(alinhar).observe(tabela);
  rola.addEventListener("scroll", () => { janela.scrollLeft = rola.scrollLeft; }, { passive: true });
  new IntersectionObserver(([x]) => {
    // Só quando o original passou por baixo da barra do topo, e não quando a tabela ainda está abaixo da tela.
    titulos.hidden = x.isIntersecting || x.boundingClientRect.top > innerHeight / 2;
    if (!titulos.hidden) alinhar();
  }, { rootMargin: "-62px 0px 0px", threshold: 1 }).observe(cab.rows[0].cells[0]);
  return el("div", { class: "quadro" }, titulos, rola);
}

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
        area.querySelectorAll(".rola thead button")[COLUNAS.findIndex((c) => c[1] === k)].focus();
      });
      return el("th", { scope: "col", "aria-sort": ordem === k ? (desc ? "descending" : "ascending") : "none" }, b);
    });
    const corpo = linhas.slice(0, filtro.limite).map((e) => el("tr", {},
      el("td", {}, el("a", { class: "emp", href: `#/${chave(e)}`, title: e.nome }, logo(e), el("span", { class: "nome" }, el("b", {}, e.tickers.join(" · ") || "Sem código"), e.nome))),
      ...COLUNAS.slice(1).map(([, k, f]) => el("td", {}, e[k] == null ? "–" : f(e[k])))));
    const rolagem = area.querySelector(".rola")?.scrollLeft ?? 0;
    area.replaceChildren(comTitulosFixos(el("table", {}, el("thead", {}, el("tr", {}, ...cab)), el("tbody", {}, ...corpo))));
    area.querySelector(".rola").scrollLeft = rolagem;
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
const estado = { visao: "trimestral", tabela: "dre", resultado: "1a", preco: "5a", abertos: new Set() };

/** Lista do que abre ao tocar: nome e conclusão ficam à vista. Item: { id, nome, conclusao, corpo }. O que está aberto continua aberto ao trocar o período ou a empresa. */
function listaAberta(itens) {
  return itens.length ? el("ul", { class: "itens" }, ...itens.map(({ id, nome, conclusao, corpo }) => {
    const item = el("details", { class: "item" }, el("summary", {}, el("span", { class: "titulo" }, nome), el("span", { class: "sec" }, conclusao)), el("div", { class: "corpo largo" }, ...corpo));
    item.open = estado.abertos.has(id);
    item.addEventListener("toggle", () => (item.open ? estado.abertos.add(id) : estado.abertos.delete(id)));
    return el("li", {}, item);
  })) : null;
}
const larguraInteira = () => (innerWidth < 600 ? 340 : 720);

/** Cartões com valor, variação e como ler. Item: [nome, formato, série, como ler, subir é bom, verbete]. */
function blocos(lista, i, j, per) {
  return lista.map(([nome, f, s, frase, bomSubir, idTermo]) => {
    const [a, b] = [s[i], s[j]];
    let delta = null;
    if (a != null && b != null) {
      const dif = a - b;
      const texto = f === pct ? `${Math.abs(dif * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} p.p.`
        : f === abreviado && b > 0 && a > 0 ? pct(Math.abs(a / b - 1)) : `era ${f(b)}`;
      const classe = dif === 0 ? "" : dif * bomSubir > 0 ? "bom" : "ruim";
      delta = el("div", { class: "delta" }, el("span", { class: `variou ${classe}` }, `${dif > 0 ? "▲" : dif < 0 ? "▼" : "="} ${texto}`), el("span", { class: "sec" }, ` vs. ${per}`));
    }
    return el("div", { class: "bloco" }, el("div", { class: "sec" }, comTermo(nome, termo(idTermo))), el("div", { class: "valor" }, a == null ? "–" : f(a)), delta, minigrafico(s.slice(Math.max(0, i - 8), i + 1)), el("p", { class: "sec" }, frase));
  });
}

/** Indicadores que saíram do destaque e ficam no aprofundamento. */
function outrosNumeros(d) {
  const v = d.valores, r = d.razoes;
  return [
    ["Receita", abreviado, v.receita, "Tudo que a empresa ganhou no período", 1, "receita"],
    ["EBITDA", abreviado, v.ebitda, "Lucro da operação antes de juros, impostos e depreciação", 1, "ebitda"],
    ["Lucro líquido", abreviado, v.lucro, "O que sobrou para os sócios", 1, "lucro-liquido"],
    ["Liquidez corrente", multiplo, r.liquidez, "Acima de 1, os recursos de curto prazo cobrem as contas de curto prazo", 1, "liquidez"],
    ["Patrimônio líquido", abreviado, v.pl, "Inclui a parte dos sócios não controladores", 1, "patrimonio-liquido"],
    ["Resultado da intermediação", abreviado, d.tipo === "banco" ? v.resultadoBruto : null, "O que o banco ganha emprestando e investindo, menos o que paga para captar. Cada banco soma itens diferentes: compare só com o próprio passado.", 1, "intermediacao"],
  ].filter(([, , s]) => s?.some((x) => x != null));
}

/** Onde o múltiplo de hoje está entre o menor e o maior fim de ano. A frase repete os limites, então o desenho é só apoio visual. */
function reguaMultiplo(x) {
  const lado = (v) => `${(v / (Math.max(x.max, x.atual) * 1.05)) * 100}%`;
  return [el("div", { class: "regua", "aria-hidden": "true" }, el("i", { style: `left:${lado(x.min)};width:${lado(x.max - x.min)}` }),
    ...x.anos.map((v) => el("s", { style: `left:${lado(v)}` })), el("b", { style: `left:${lado(x.atual)}` })), el("p", { class: "sec" }, x.frase)];
}

/** Quanto a bolsa paga pela empresa e quanto a ação distribui. */
function precos(e) {
  const c = e.cotacao;
  const bdr = /3[1-9]$/.test(c.principal);
  const cartao = (nome, id, valor, frase, faixa) => el("div", { class: "bloco" }, el("div", { class: "sec" }, comTermo(nome, termo(id))), el("div", { class: "valor" }, valor), ...(faixa ? reguaMultiplo(faixa) : []), el("p", { class: "sec" }, frase));
  const y = c.dividendos;
  const rendimento = bdr ? null : cartao("Dividend yield (12 meses)", "dividend-yield", y ? pct2(y.rendimento) : "–",
    !y ? "Sem dados suficientes na B3" : y.porAcao ? `Distribuiu ${reais(y.porAcao)} por ação, antes de impostos` : "Não distribuiu dividendos nem JCP em 12 meses");
  const outras = c.precos.slice(1).map((p) => `${p.t} ${reais(p.preco)}`).join(" · ");
  const medio = precoLucroMedio(e);
  const sobreMedia = medio ? `. Sobre o lucro médio de ${medio.anos}: ${multiplo(medio.valor)}` : "";
  const semLucro = e.trimestral.valores.lucro12.at(-1) <= 0;
  const cartoes = c.valorMercado == null ? [rendimento] : [
    cartao("P/L", "pl", c.precoLucro == null ? "–" : multiplo(c.precoLucro), (c.precoLucro != null ? "Anos de lucro atual equivalentes ao preço" : semLucro ? "Não existe: houve prejuízo em 12 meses" : "Sem dados suficientes para calcular") + sobreMedia, faixaMultiplo(c, "precoLucro")),
    cartao("P/VP", "pvp", c.precoVp == null ? "–" : multiplo(c.precoVp), c.precoVp != null ? `Para cada R$ 1 de patrimônio, a bolsa paga ${reais(c.precoVp)}` : "Não existe: o patrimônio está negativo", faixaMultiplo(c, "precoVp")),
    rendimento,
    cartao("Valor de mercado", "valor-mercado", abreviado(c.valorMercado), "Quanto a bolsa avalia que a empresa toda vale")];
  return [cartoes.some(Boolean) ? el("div", { class: "blocos valores" }, ...cartoes) : null,
    c.valorMercado == null ? el("p", { class: "sec outras" }, bdr ? "Valor de mercado, P/L, P/VP e dividend yield: não calculados para BDR." : "Valor de mercado, P/L e P/VP: sem dados suficientes para calcular.") : null,
    outras ? el("p", { class: "sec outras" }, `Outros códigos da mesma empresa: ${outras}`) : null];
}

const PRINCIPAIS = 2; // gráficos abertos na evolução; os outros abrem ao tocar

/** Um gráfico por medida, com a conclusão no título, para os últimos `n` trimestres ou anos. Os primeiros de cada lista são os principais. */
function graficosLeigos(d, n, anual, notas) {
  const fim = (sujeito, s, porcento = false) => concluir(sujeito, s, d.datas, { porcento, n, anual });
  const quando = anual ? ` no fim de ${periodo(d.datas.at(-1), true)}` : "";
  const v = d.valores, r = d.razoes, i = d.datas.length - 1;
  const lucro = { cabeca: fim("O lucro", v.lucro), titulo: "Lucro líquido", termo: "lucro-liquido", f: abreviado, series: [["Lucro líquido", v.lucro]] };
  const roe = { cabeca: fim("O retorno", r.roe, true), titulo: "ROE", termo: "roe", tipo: "linha", f: pct, series: [["ROE", r.roe]] };
  const basileia = { cabeca: fim("O capital", r.basileia, true), titulo: "Índice de Basileia", termo: "basileia", tipo: "linha", f: pct, series: [["Índice de Basileia", r.basileia]] };
  // A série começa em 2025: com um ponto só, não há evolução para mostrar.
  const inadimplencia = r.inadimplencia?.slice(-n).filter((x) => x != null).length > 1 && { cabeca: concluir("A inadimplência", r.inadimplencia, d.datas, { porcento: true, n, anual, estavel: 0.001 }), titulo: "Inadimplência", termo: "inadimplencia", tipo: "linha", f: pct, series: [["Inadimplência", r.inadimplencia]] };
  const receita = { cabeca: fim("A receita", v.receita), titulo: "Receita", termo: "receita", f: abreviado, series: [["Receita", v.receita]] };
  const patrimonio = { cabeca: fim("O patrimônio", v.plControl), titulo: "Patrimônio dos sócios", termo: "patrimonio-liquido", f: abreviado, series: [["Patrimônio dos sócios", v.plControl]] };
  const dl = v.dividaLiquida?.[i];
  const itens = {
    banco: [lucro, roe, { cabeca: fim("A reserva para perdas", v.perdasCredito), titulo: "Perdas com crédito", termo: "perdas-credito", f: abreviado, series: [["Perdas com crédito", v.perdasCredito]] }, inadimplencia, basileia, patrimonio],
    seguradora: [receita, lucro, roe, patrimonio],
    geral: [receita, lucro,
      { cabeca: fim("A margem líquida", r.margemLiquida, true), titulo: "Margem líquida", termo: "margem", tipo: "linha", f: pct, series: [["Margem líquida", r.margemLiquida]] },
      { cabeca: dl == null ? "Dívida e caixa" : dl <= 0 ? `O caixa cobre a dívida e sobram ${abreviado(-dl)}${quando}` : `A dívida supera o caixa em ${abreviado(dl)}${quando}`, titulo: "Dívida e caixa", termo: "divida-bruta", f: abreviado, series: [["Dívida bruta", v.divida], ["Caixa e aplicações", v.caixa]] },
      { cabeca: fim("O caixa da operação", v.fco), titulo: "Caixa da operação", termo: "caixa-operacional", f: abreviado, series: [["Caixa da operação", v.fco]] },
      roe],
  }[d.tipo];
  const rotulos = d.datas.slice(-n).map((x) => periodo(x, anual));
  const comDado = itens.filter((g) => g && g.series.some(([, s]) => s?.[i] != null));
  // Em barras, só os dois períodos da conclusão ficam em cor.
  const comparada = (g) => {
    const j = g.tipo || g.series.length > 1 ? null : inicioComparado(g.series[0][1], d.datas, n, anual);
    return j == null || j < d.datas.length - rotulos.length ? null : j - (d.datas.length - rotulos.length);
  };
  const visiveis = d.datas.slice(-n);
  const desenhar = (g, fechado) => {
    const minhas = notas.filter((x) => x.medida === g.termo && !!x.anual === anual && visiveis.includes(x.periodo)).sort((a, b) => (a.periodo < b.periodo ? -1 : 1)).slice(-2);
    const carta = grafico({ comparada: comparada(g), tipo: "barra", largura: fechado ? larguraInteira() : 340, fechado, ...g, rotulos,
      notas: minhas.map((x) => ({ i: visiveis.indexOf(x.periodo), texto: x.texto })),
      rotulo: comTermo(fechado ? "O que é?" : g.titulo, termo(g.termo)), series: g.series.map(([nome, s], k) => ({ nome, valores: s.slice(-n), cor: `var(--s${k + 1})` })) });
    if (minhas.length) carta.append(el("p", { class: "sec" }, minhas.length > 1 ? "Fontes das notas: " : "Fonte da nota: ", ...minhas.flatMap((x, k) => [k ? " · " : null, linkFonte(x.link, x.fonte)])));
    return carta;
  };
  return [el("div", { class: "cartas" }, ...comDado.slice(0, PRINCIPAIS).map((g) => desenhar(g, false))),
    listaAberta(comDado.slice(PRINCIPAIS).map((g) => ({ id: `evolucao ${g.termo}`, nome: g.titulo, conclusao: g.cabeca, corpo: [desenhar(g, true)] })))];
}

/** Botões de período: guardam a escolha e redesenham só a própria área. */
function comPeriodos(rotulo, opcoes, chaveEstado, desenhar) {
  const area = el("div");
  const botoes = opcoes.map(([id, nome]) => {
    const b = el("button", { class: "botao", type: "button" }, nome);
    b.addEventListener("click", () => { estado[chaveEstado] = id; pintar(); });
    return [id, b];
  });
  const pintar = () => {
    // A empresa pode não ter o período escolhido na página anterior: usa o mais longo disponível.
    const atual = (opcoes.find(([id]) => id === estado[chaveEstado]) ?? opcoes.at(-1));
    for (const [id, b] of botoes) b.setAttribute("aria-pressed", String(id === atual[0]));
    area.replaceChildren(...desenhar(atual).filter(Boolean));
  };
  pintar();
  return [el("div", { class: "periodos", role: "group", "aria-label": rotulo }, ...botoes.map(([, b]) => b)), area];
}

function evolucao(e, ficha) {
  return comPeriodos("Período dos resultados", janelasResultado(e), "resultado", ([, , base, n]) => {
    const anual = base === "anual";
    const d = { ...e[base], tipo: e.tipo };
    const resposta = respostaEvolucao(d, n, anual);
    return [resposta ? el("p", { class: "resposta", role: "status" }, resposta) : null,
      anual ? el("p", { class: "sec" }, `Um ponto por ano completo, até ${periodo(d.datas.at(-1), true)}. Os valores não descontam a inflação.`) : null,
      ...graficosLeigos(d, n, anual, ficha?.notas ?? [])];
  });
}

/** Proventos pagos por ano, em até 10 anos. Fechado só quando há gráfico de preço: sem ele, este é o principal da seção. */
function graficoProventos(e, fechado) {
  const cabeca = e.anual && concluirProventos(e.anual);
  if (!cabeca) return el("p", { class: "sec outras" }, comTermo("Proventos", termo("proventos")), ": o balanço anual mais recente não detalha quanto foi pago aos acionistas.");
  const desenho = grafico({ fechado, rotulo: comTermo(fechado ? "O que é?" : "Proventos por ano", termo("proventos")), cabeca, sub: el("span", {}, "Total pago em cada ano fechado, por data de pagamento.", e.cotacao?.dividendos ? " O dividend yield usa os últimos 12 meses." : null), titulo: "Proventos pagos", tipo: "barra", f: abreviado,
    largura: larguraInteira(), rotulos: e.anual.datas.slice(-10).map((x) => periodo(x, true)),
    series: [{ nome: "Proventos pagos", valores: e.anual.valores.proventos.slice(-10), cor: "var(--s1)" }] });
  return fechado ? { id: "preco proventos", nome: "Proventos por ano", conclusao: cabeca, corpo: [desenho] } : desenho;
}

/** O que entra e o que já saiu dos 12 meses do dividend yield. */
function graficoCortes(cotacao) {
  const x = calendarioProventos(cotacao.dividendos);
  if (!x) return null;
  const rotulos = x.datas.map(mesAno);
  return grafico({ titulo: "Proventos por data de corte", fechado: true, tipo: "barra", f: reais, largura: larguraInteira(), rotulos, cinzas: x.cinzas, escritos: x.escritos,
    grupos: [{ de: 0, texto: `Antes: ${reais(x.antes)}` }, { de: x.cinzas.length, texto: `No yield: ${reais(x.dentro)}`, forte: true }],
    sub: "Por ação, antes de impostos, no mês da data de corte: o último dia para ter direito. Só os últimos 12 meses entram no dividend yield.",
    series: [{ nome: "Por ação", valores: x.valores, cor: "var(--s1)" }] });
}

/** De onde vêm os dividendos e o que pode mudar: gráfico pelos dados da B3 e, se houver ficha, os pontos escritos à mão. */
function origemDividendos(ficha, cotacao) {
  const cortes = graficoCortes(cotacao);
  if (!ficha?.dividendos) return cortes && { id: "preco origem", nome: "Origem dos dividendos", conclusao: cotacao.dividendos.porAcao ? `O dividend yield soma ${reais(cotacao.dividendos.porAcao)} por ação em 12 meses` : "Sem proventos com data de corte nos últimos 12 meses", corpo: [cortes] };
  const { dividendos: d, revisadoEm, consultadoEm } = ficha;
  const lista = (nome, pontos) => [el("h4", {}, nome), el("ul", { class: "pontos" }, ...pontos.map((x) => el("li", {}, el("b", {}, `${x.titulo}. `), x.texto, x.link ? " " : null, x.link ? linkFonte(x.link, x.fonte) : null)))];
  return { id: "preco origem", nome: "Origem dos dividendos", conclusao: d.conclusao, corpo: [
    cortes,
    revisadoEm ? null : el("p", { class: "antiga" }, "Rascunho: ainda sem revisão. Só aparece neste computador."),
    ...lista("O que explica", d.motivos), ...lista("Pontos de atenção", d.atencao),
    el("p", { class: "sec" }, `Consultado em ${dia(consultadoEm)}. O passado não garante os próximos pagamentos.`)].filter(Boolean) };
}

/** Gráfico de preço à vista; múltiplos, proventos por ano e origem dos dividendos abrem ao tocar. */
function graficosValor(e, ficha) {
  const fechado = !!e.cotacao.historico;
  const proventos = graficoProventos(e, fechado);
  const naLista = fechado && !!proventos.corpo;
  const origem = origemDividendos(ficha, e.cotacao);
  return [...graficoPreco(e.cotacao), listaAberta([...graficosMultiplos(e), ...(naLista ? [proventos] : []), ...(origem ? [origem] : [])]), naLista ? null : proventos];
}

function graficoPreco(c) {
  if (!c?.historico) return [];
  return comPeriodos("Período do preço", janelasPreco(c.historico), "preco", ([id, nome, , por]) => {
    const pontos = recortarPreco(c.historico, id);
    const datas = pontos.map((p) => p.data);
    const unidade = por === "mes" ? "mês" : por;
    const volume = volumeDosPontos(pontos, c.volumes, id);
    const notas = (c.notas ?? []).filter((x) => x.data > datas[0]);
    return [grafico({ rotulo: "Preço da ação", cabeca: concluirPreco(pontos, nome), titulo: `Preço de ${c.principal}`, tipo: "linha", f: reais, largura: larguraInteira(),
      sub: el("span", {}, `Fechamento de cada ${unidade}, ajustado por desdobramentos e bonificações, sem dividendos nem inflação. O eixo acompanha o período e não começa no zero.`,
        volume ? " Barras: " : null, volume ? comTermo("volume negociado", termo("volume")) : null, volume ? ` em cada ${unidade}.` : null),
      ajustado: true, volume: volume && { nome: "Volume", valores: volume, f: abreviado },
      rotulos: por === "mes" ? datas.map(mesAno) : datas.map(dia), eixo: por === "dia" ? datas.map((x) => dia(x).slice(0, 5)) : datas.map(mesAno),
      series: [{ nome: c.principal, valores: pontos.map((p) => p.preco), cor: "var(--s1)" }] }),
    ...notas.map((x) => el("p", { class: "sec outras" }, x.texto))];
  });
}

/** P/L e P/VP de hoje ao lado dos de cada fim de ano. Só para quem tem histórico de preço conferido. */
function graficosMultiplos(e) {
  const c = e.cotacao, ultimo = periodo(e.trimestral.datas.at(-1));
  return [["P/L", "precoLucro", "pl", "lucro do ano", `lucro dos 12 meses até o ${ultimo}`, "O P/L sobe quando o preço sobe ou quando o lucro cai."], ["P/VP", "precoVp", "pvp", "patrimônio no fim do ano", `patrimônio do ${ultimo}`, "O P/VP costuma acompanhar o ROE."]]
    .map(([nome, medida, verbete, base, baseAtual, como]) => {
      const serie = multiploNoTempo(c, medida);
      if (!serie) return null;
      const titulo = `${nome} por ano`;
      return { id: `preco ${verbete}`, nome: titulo, conclusao: concluirMultiplo(nome, serie), corpo: [
        grafico({ titulo, fechado: true, rotulo: comTermo("O que é?", termo(verbete)), tipo: "barra", destaque: true, f: multiplo, largura: larguraInteira(),
          sub: `Anos: preço do último pregão e ${base}. Atual: preço de ${dia(c.data)} e ${baseAtual}.`, rotulos: serie.rotulos, series: [{ nome, valores: serie.valores, cor: "var(--s1)" }] }),
        el("p", { class: "sec" }, `${como} Juros do país e mudanças no negócio também pesam, então estar longe do passado não diz, sozinho, se o preço é alto ou baixo.`)] };
    }).filter(Boolean);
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

function composicao(d, qual, titulo, sub) {
  const linhas = d.linhas[qual];
  const i = (linhas[0]?.v.length ?? 0) - 1; // as linhas trazem só os últimos períodos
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
  const linhas = d.linhas[estado.tabela];
  const n = linhas[0]?.v.length ?? 0;
  return el("div", { class: "rola" }, el("table", {},
    el("thead", {}, el("tr", {}, el("th", { scope: "col" }, "R$ milhões"), ...d.datas.slice(d.datas.length - n).reverse().map((x) => el("th", { scope: "col" }, periodo(x, anual))))),
    el("tbody", {}, ...linhas.map((l) => el("tr", { class: l.c.length <= 4 ? "n1" : "n3" },
      el("td", { class: "conta" }, comTermo(l.d, termoDaConta(l.d))),
      ...[...l.v].reverse().map((x) => el("td", {}, x == null ? "–" : (x / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }))))))));
}

function grupoBotoes(rotulo, opcoes, atual, aoEscolher) {
  return el("div", { class: "grupo", role: "group", "aria-label": rotulo }, ...opcoes.map(([id, nome]) => {
    const b = el("button", { class: "botao", "aria-pressed": String(id === atual) }, nome);
    b.addEventListener("click", () => aoEscolher(id));
    return b;
  }));
}

/** Seção com título curto e neutro; a primeira frase traz o dado principal. `ponte` leva à seção seguinte. */
function secao(id, titulo, resposta, conteudo, ponte) {
  return el("section", { class: "secao", id }, el("h2", { tabindex: "-1" }, titulo), resposta ? el("p", { class: "resposta" }, resposta) : null,
    ...conteudo.filter(Boolean), ponte ? el("p", { class: "ponte" }, ponte) : null);
}

/** Índice lateral que acompanha a leitura. Botões, e não âncoras: o # do endereço já escolhe a tela. */
function indicePagina(itens) {
  return el("nav", { class: "indice", "aria-label": "Nesta página" }, ...itens.map(([id, nome]) => {
    const b = el("button", { type: "button", "data-secao": id }, nome);
    b.addEventListener("click", () => {
      const s = document.getElementById(id);
      s.scrollIntoView();
      s.querySelector("h2").focus({ preventScroll: true });
    });
    return b;
  }));
}

/** Balanço, demonstrações e séries longas. Só esta parte muda entre trimestral e anual. */
function aprofundamento(e) {
  const area = el("div");
  const pintar = () => {
    const anual = estado.visao === "anual" && !!e.anual;
    const d = { ...(anual ? e.anual : e.trimestral), tipo: e.tipo };
    const i = d.datas.length - 1, j = posicaoAntes(d.datas, 12);
    const visoes = [["trimestral", "Trimestral"], ...(e.anual ? [["anual", "Anual"]] : [])];
    const areaTabela = el("div");
    const pintarTabela = () => areaTabela.replaceChildren(
      el("div", { class: "filtros" }, grupoBotoes("Demonstração", [["dre", "Resultado"], ["ativo", "Ativo"], ["passivo", "Passivo"]], estado.tabela, (t) => { estado.tabela = t; pintarTabela(); })),
      tabela(d, anual));
    pintarTabela();
    area.replaceChildren(
      el("div", { class: "filtros" }, grupoBotoes("Período", visoes, anual ? "anual" : "trimestral", (x) => { estado.visao = x; pintar(); })),
      el("h3", {}, `O balanço em ${d.datas[i].split("-").reverse().join("/")}`),
      el("div", { class: "cartas" }, composicao(d, "ativo", "O que a empresa tem", "Ativo: bens, dinheiro e valores a receber"),
        composicao(d, "passivo", "De onde veio o dinheiro", "Passivo: dívidas, obrigações e capital dos sócios")),
      el("h3", {}, `Outros números, ${periodo(d.datas[i], anual)}`),
      el("div", { class: "blocos" }, ...blocos(outrosNumeros(d), i, j, anual ? "ano anterior" : j < 0 ? "" : periodo(d.datas[j]))),
      el("h3", {}, anual ? "Os últimos anos" : "Os últimos 12 trimestres"),
      el("div", { class: "cartas" }, ...graficos(d, anual ? 10 : 12, anual)),
      el("h3", {}, "Demonstrações completas"), areaTabela);
  };
  pintar();
  return area;
}

const NOTAS = [
  "As empresas não publicam o 4º trimestre separado. Ele é o resultado do ano menos os nove primeiros meses, então pode incluir ajustes de meses anteriores.",
  "3T26 é o trimestre encerrado em setembro de 2026, mesmo para empresas cujo ano fiscal não começa em janeiro.",
  "Variação menor que 2% aparece como estável.",
  "EBITDA é o resultado antes de juros e impostos, mais a depreciação e amortização informadas na Demonstração do Valor Adicionado ou, na falta dela, no fluxo de caixa. A empresa pode divulgar um EBITDA ajustado diferente.",
  "Dívida soma empréstimos, financiamentos e debêntures. Arrendamentos só entram quando a empresa os informa nessas contas.",
  "O preço antigo é dividido pela proporção de cada desdobramento ou bonificação posterior, para ser comparável ao de hoje. Dividendos não são descontados. O gráfico só aparece para empresas com esses eventos conferidos.",
  "A cotação é o último fechamento publicado pela B3. O valor de mercado usa o número de ações do último balanço, então desdobramentos, grupamentos ou emissões feitos depois dele distorcem P/L e P/VP até o balanço seguinte.",
  "A média do ROE usa os 5 últimos anos fechados. O P/L sobre o lucro médio divide o valor de mercado atual pela média do lucro dos 3 últimos anos fechados, sem descontar a inflação. Se faltar um dos anos, a média não aparece. A do ROE também some se algum ano passar de 100%, o que acontece quando o patrimônio é quase zero.",
  "P/L e P/VP por ano usam o preço do último pregão de dezembro e o balanço daquele ano, que só foi publicado no começo do ano seguinte. A série começa em 2020 porque, antes disso, os arquivos da CVM não trazem a quantidade de ações.",
  "Dividend yield: dividendos e JCP por ação informados pela B3, com direito adquirido nos últimos 12 meses, antes de impostos, divididos pelo último preço. Valores anteriores a desdobramentos, bonificações e grupamentos são ajustados.",
  "Inadimplência dos bancos: dado do Banco Central. Soma os contratos com parcela atrasada há mais de 90 dias e divide pela carteira total, inclusive no exterior. Por isso difere do que cada banco divulga.",
  "A inadimplência subiu também por uma mudança de regra: desde 2025, os bancos podem manter dívidas atrasadas na conta por mais tempo. O Banco Central estima que, sem isso, a taxa de todo o sistema seria 0,78 ponto percentual menor em junho de 2026.",
  "Na comparação entre empresas, os números do balanço são sempre do mesmo trimestre para todas. P/L, P/VP e dividend yield usam o último preço.",
  "Bancos e seguradoras não têm EBITDA nem dívida líquida, porque essas medidas não fazem sentido para eles.",
  "Algumas empresas entregam a receita de certos trimestres já com despesas ou custos descontados. Nesses períodos, a receita e a margem ficam em branco.",
  "O traço (–) indica que a empresa não informou o dado ou que a conta não se aplica.",
];

const dia = (x) => x.split("-").reverse().join("/");
const linkFonte = (link, texto) => (/^https:\/\//.test(link) ? el("a", { href: link, target: "_blank", rel: "noopener" }, texto) : null);

/** Notícia ou opinião em uma linha. À vista: título, selo, autor, data, preço-alvo e aviso de idade. Ao tocar: resumo, argumento e link. */
function itemFonte(x, balanco) {
  const hoje = new Date().toISOString().slice(0, 10);
  const aviso = x.tipo === "opiniao" ? avisoIdade(x, hoje, balanco) : avisoNoticia(x, hoje);
  const alvo = x.precoAlvo != null ? ` · Preço-alvo ${reais(x.precoAlvo)}${x.prazo ? ` (${x.prazo})` : ""}` : "";
  return el("li", {}, el("details", { class: "item" },
    el("summary", {}, el("span", { class: "titulo" }, x.titulo),
      el("span", { class: "sec" }, el("span", { class: `selo ${x.origem}` }, SELOS[x.origem]), ` ${x.autor} · ${dia(x.data)}${alvo}`),
      aviso ? el("span", { class: "antiga" }, aviso) : null),
    el("div", { class: "corpo" }, el("p", {}, x.resumo),
      x.argumento ? el("p", {}, el("b", {}, "Por quê: "), x.argumento) : null,
      linkFonte(x.link, x.tipo === "opiniao" ? "Ler a fonte" : "Ler a notícia"))));
}
/** Lista com até 4 itens à vista. Os outros abrem no "+", em uma caixa menor. `nomes` é o singular e o plural do que a lista traz. */
function listaFontes(itens, nomes, balanco) {
  const lista = (xs) => el("ul", { class: "itens" }, ...xs.map((x) => itemFonte(x, balanco)));
  const { aVista, resto } = dividir(itens);
  if (!resto.length) return lista(aVista);
  return el("div", {}, lista(aVista), el("details", { class: "mais" },
    el("summary", { "aria-label": `Mais ${resto.length} ${nomes[resto.length === 1 ? 0 : 1]}` }, String(resto.length)), lista(resto)));
}

/** Fatos relevantes da CVM: título escrito pela empresa, sem resumo nosso. */
function listaFatos(fatos) {
  return el("ul", { class: "fatos" }, ...fatos.map((x) => el("li", {}, el("span", { class: "sec" }, dia(x.data)), linkFonte(x.link, x.titulo))));
}

/** Sem ficha, a seção mostra só o que a empresa entregou à CVM. */
function secaoFatos(fatos) {
  if (!fatos.length) return null;
  return secao("noticias", "Fatos relevantes", fatos.length === 1 ? "Este é o fato relevante mais recente." : `Estes são os ${fatos.length} fatos relevantes mais recentes.`, [
    el("p", { class: "sec" }, el("span", { class: "selo oficial" }, SELOS.oficial), " ", comTermo("Fato relevante", termo("fato-relevante")), ": título dado pela própria empresa, com o documento entregue à CVM."),
    listaFatos(fatos)], "A seguir, os dados financeiros.");
}

function secaoNoticias(ficha, fatos) {
  const { principais, outros } = separar(ficha);
  if (!principais.length) return null;
  return secao("noticias", "Notícias recentes", null, [
    ficha.revisadoEm ? null : el("p", { class: "antiga" }, "Rascunho: notícias e opiniões ainda sem revisão. Só aparecem neste computador."),
    el("p", { class: "sec" }, "Toque em uma notícia para ler o resumo."),
    listaFontes([...principais, ...outros], ["notícia", "notícias"]),
    fatos.length ? el("details", { class: "dobra" }, el("summary", {}, "Últimos fatos relevantes na CVM"), listaFatos(fatos)) : null,
  ], "A seguir, os dados financeiros.");
}

function secaoOpinioes(ficha, balanco) {
  const { opinioes } = separar(ficha);
  if (!opinioes.length) return null;
  return secao("opinioes", "Opiniões de analistas", ficha.sintese, [
    el("p", { class: "sec" }, `São opiniões de terceiros, consultadas em ${dia(ficha.consultadoEm)}. O Balancinho não recomenda compra nem venda, e as casas podem ter negócios com a empresa. O `,
      comTermo("preço-alvo", termo("preco-alvo")), " é a estimativa de cada casa, não uma promessa. Toque em uma opinião para ler o argumento."),
    listaFontes(opinioes, ["opinião", "opiniões"], balanco),
    ficha.estudos.length ? el("details", { class: "dobra" }, el("summary", {}, "Estudos sobre previsões"),
      el("div", { class: "fontes" }, ...ficha.estudos.map((x) => el("article", { class: "carta fonte" }, el("p", { class: "sec" }, `${x.autor} · ${x.ano}`), el("h3", {}, x.titulo), el("p", {}, x.resumo), linkFonte(x.link, "Ler o estudo"))))) : null,
  ]);
}

/** Uma medida em barras, com a empresa da página em destaque. A ordem das empresas nunca muda, para não virar ranking. */
function barrasPares(pares, id, [medida, nome, , f, verbete]) {
  const { valores, data } = pares.medidas[medida];
  const maior = Math.max(...valores.filter((v) => v != null), 0);
  return el("div", { class: "medida" }, el("h4", {}, comTermo(nome, termo(verbete))), el("p", { class: "sec" }, data ? periodo(data) : `Preço de ${dia(pares.precoEm)}`),
    el("ul", { class: "pares" }, ...pares.empresas.map((e, i) => el("li", e.id === id ? { "aria-current": "true" } : {}, el("span", {}, e.nome),
      el("span", { class: "trilho" }, valores[i] > 0 ? el("i", { style: `width:${(valores[i] / maior) * 100}%` }) : null),
      el("span", { class: "quanto" }, valores[i] == null ? "–" : f(valores[i]))))));
}

/** Só para empresas de um grupo de pares.json. Vem depois da leitura da própria empresa. */
function secaoPares(e) {
  const { pares } = e;
  if (!pares) return null;
  const duplas = DUPLAS_PARES.map((d) => ({ ...d, medidas: d.medidas.filter(([m]) => pares.medidas[m]) })).filter((d) => d.medidas.length);
  if (!duplas.length) return null;
  const outras = pares.empresas.filter((x) => x.id !== e.id).flatMap((x, i) => [i ? " · " : "", el("a", { href: `#/${x.ticker}` }, x.nome)]);
  const corpo = (d) => [el("div", { class: "medidas" }, ...d.medidas.map((m) => barrasPares(pares, e.id, m))), el("p", { class: "sec" }, (e.tipo === "banco" && d.comoBanco) || d.como)];
  const misturados = pares.medidas.precoLucro && new Set(pares.empresas.map((x) => x.balanco)).size > 1;
  return secao("pares", pares.titulo, respostaPares(pares, e.id), [
    el("p", { class: "sec" }, "A ordem é sempre a mesma e não é um ranking.", misturados ? " P/L e P/VP usam o último balanço de cada empresa, e no momento eles são de trimestres diferentes." : null),
    pares.nota ? el("p", { class: "sec" }, pares.nota) : null,
    el("div", { class: "carta dupla" }, el("h3", {}, duplas[0].titulo), ...corpo(duplas[0])),
    listaAberta(duplas.slice(1).map((d) => ({ id: `pares ${d.titulo}`, nome: d.titulo, conclusao: resumoDupla(pares, e.id, d.medidas), corpo: corpo(d) }))),
    el("p", { class: "outras" }, "A comparação mostra a diferença, não o motivo dela. Veja também: ", ...outras, "."),
  ]);
}

/** Até quatro números de partida, logo abaixo do nome. */
function painel(e, d, i) {
  const c = e.cotacao;
  const itens = [
    d.valores.lucro[i] != null && [d.valores.lucro[i] < 0 ? "Prejuízo no trimestre" : "Lucro no trimestre", abreviado(Math.abs(d.valores.lucro[i])), periodo(d.datas[i])],
    c && [`Preço da ação ${c.principal}`, reais(c.preco), `em ${dia(c.data)}`],
    c?.dividendos && ["Dividend yield (12 meses)", pct2(c.dividendos.rendimento), `${reais(c.dividendos.porAcao)} por ação`],
    c?.valorMercado != null && ["Valor na bolsa", abreviado(c.valorMercado), "todas as ações somadas"],
  ].filter(Boolean);
  return itens.length ? el("dl", { class: "painel" }, ...itens.map(([nome, valor, nota]) => el("div", {}, el("dt", {}, nome), el("dd", {}, valor), el("dd", { class: "sec" }, nota)))) : null;
}

function paginaEmpresa(e, ficha) {
  document.title = `${chave(e)} – Balancinho`;
  const d = { ...e.trimestral, tipo: e.tipo };
  const i = d.datas.length - 1, j = posicaoAntes(d.datas, 12);

  const fav = el("button", { class: "botao" });
  const pintarFav = () => { const f = favoritas.has(e.id); fav.setAttribute("aria-pressed", String(f)); fav.textContent = f ? "★ Favorita" : "☆ Favoritar"; };
  fav.addEventListener("click", () => { alternarFavorita(e.id); pintarFav(); });
  pintarFav();

  const [abertura, ...frases] = resumir(d);
  const caminho = "A seguir, a evolução dos resultados.";
  const comparacao = secaoPares(e);
  const regularidade = respostaRegularidade(e.anual);
  const curadas = ficha && secaoNoticias(ficha, e.fatos);
  const depoisDoResumo = curadas ? "A seguir, as notícias recentes." : e.fatos.length ? "A seguir, os fatos relevantes." : "A seguir, os números por trás desse resumo.";
  const secoes = [
    ["resumo", "Resumo", secao("resumo", "Último trimestre", abertura,
      [frases.length ? el("ul", { class: "frases" }, ...frases.map((f) => el("li", {}, f))) : null], depoisDoResumo)],
    curadas ? ["noticias", "Notícias", curadas] : ["noticias", "Fatos", secaoFatos(e.fatos)],
    ["numeros", "Dados", secao("numeros", "Dados financeiros", respostaNumeros(d),
      [regularidade ? el("p", {}, regularidade) : null, el("div", { class: "blocos" }, ...blocos(numeros(d, e.anual), i, j, j < 0 ? "" : periodo(d.datas[j])))], e.cotacao ? "A seguir, o preço e os dividendos." : caminho)],
    e.cotacao && ["preco", "Preço", secao("preco", "Preço e dividendos", respostaValor(e.cotacao),
      [...precos(e), ...graficosValor(e, ficha)], caminho)],
    ["trimestres", "Evolução", secao("trimestres", "Evolução dos resultados", null, evolucao(e, ficha), comparacao ? "A seguir, a comparação com outras empresas do mesmo tipo." : null)],
    ["pares", "Comparação", comparacao],
    ficha && ["opinioes", "Opiniões", secaoOpinioes(ficha, { entregue: e.entregue, trimestre: e.trimestral.datas.at(-1) })],
    ["fundo", "Balanço", secao("fundo", "Balanço completo", "Aqui ficam o balanço inteiro, as séries longas e o documento oficial.", [
      el("details", { class: "dobra" }, el("summary", {}, "Balanço e demonstrações"), aprofundamento(e)),
      el("details", { class: "dobra" }, el("summary", {}, "Como os números são calculados"), el("ul", { class: "notas" }, ...NOTAS.map((n) => el("li", {}, n)))),
      /^https:\/\/www\.rad\.cvm\.gov\.br\//.test(e.documento ?? "") ? el("a", { class: "botao", href: e.documento, target: "_blank", rel: "noopener" }, "Baixar o balanço da CVM") : null])],
  ].filter((s) => s?.[2]);

  tela.replaceChildren(el("div", { class: "pagina" }, indicePagina(secoes), el("article", { class: "leitura" },
    el("div", { class: "cabeca" },
      el("div", { class: "identidade" }, logo(e), el("div", {}, el("h1", {}, e.tickers.join(" · ") || e.nome), e.tickers.length ? el("p", {}, e.nome) : null,
        el("p", { class: "sec" }, `${e.razaoSocial ? `${e.razaoSocial} · ` : ""}${e.setor} · ${e.consolidado ? "Balanço consolidado" : "Balanço individual"}${e.entregue ? ` · Último entregue em ${dia(e.entregue)}` : ""}`))),
      fav),
    painel(e, d, i),
    ...secoes.map(([, , s]) => s))));
  progredir();
}

// ---------- Progresso de leitura ----------
const progresso = $("#progresso");
/** Destaca no índice a seção que está sendo lida. */
function marcarSecao(artigo, noFim) {
  const secoes = [...artigo.querySelectorAll(".secao")];
  const atual = (noFim ? secoes.at(-1) : secoes.findLast((s) => s.getBoundingClientRect().top < innerHeight * 0.3)) ?? secoes[0];
  const indice = tela.querySelector(".indice");
  for (const b of indice.children) {
    const ativa = b.dataset.secao === atual.id;
    if (ativa === b.hasAttribute("aria-current")) continue;
    b.toggleAttribute("aria-current", ativa);
    if (ativa) { b.setAttribute("aria-current", "true"); indice.scrollTo({ left: b.offsetLeft - indice.clientWidth / 2 + b.offsetWidth / 2 }); }
  }
}

function progredir() {
  const artigo = tela.querySelector(".leitura");
  progresso.hidden = !artigo;
  if (!artigo) return;
  const total = document.documentElement.scrollHeight - innerHeight;
  progresso.firstElementChild.style.transform = `scaleX(${total > 0 ? Math.min(1, scrollY / total) : 1})`;
  marcarSecao(artigo, scrollY >= total - 2);
}
addEventListener("scroll", progredir, { passive: true });
addEventListener("resize", progredir);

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
      const [dados, ficha] = achada ? await Promise.all([pegar(`dados/empresas/${achada.id}.json`), pegarFicha(achada.id)]) : [];
      if (meu !== pedido) return;
      if (dados) { estado.visao = "trimestral"; estado.tabela = "dre"; paginaEmpresa(identificar(dados), ficha); }
      else tela.replaceChildren(el("p", { class: "aviso" }, `Não encontrei "${id}". Tente buscar pelo nome da empresa.`));
    }
  } catch {
    if (meu === pedido) tela.replaceChildren(el("p", { class: "aviso" }, "Não foi possível carregar os dados. Recarregue a página para tentar de novo."));
  }
  progredir();
  if (ev) { scrollTo(0, 0); tela.focus({ preventScroll: true }); }
}
addEventListener("hashchange", rotear);
rotear();
