import { el, escala } from "./formato.js";

const A = 230, M = { t: 22, d: 14, b: 26, e: 74 };
const FAIXA_VOLUME = 74; // altura extra, abaixo do preço

/** Coluna com a ponta de dados arredondada e a base reta. */
function coluna(x, larg, y0, y1) {
  const r = Math.min(4, larg / 2, Math.abs(y1 - y0));
  const s = y1 < y0 ? 1 : -1;
  return `M${x},${y0}V${y1 + s * r}Q${x},${y1} ${x + r},${y1}H${x + larg - r}Q${x + larg},${y1} ${x + larg},${y1 + s * r}V${y0}Z`;
}

const dica = document.querySelector("#dica");
function mostrarDica(titulo, itens, caixa) {
  dica.replaceChildren(el("span", {}, titulo), ...itens.map(([cor, valor, nome]) => el("div", {}, el("i", { style: `background:${cor}` }), el("b", {}, valor), el("span", {}, nome))));
  dica.hidden = false;
  const l = Math.min(innerWidth - dica.offsetWidth - 8, Math.max(8, caixa.left + caixa.width / 2 - dica.offsetWidth / 2));
  dica.style.left = `${l}px`;
  dica.style.top = `${Math.max(8, caixa.top - dica.offsetHeight - 6)}px`;
}
const esconderDica = () => (dica.hidden = true);
addEventListener("scroll", esconderDica, { passive: true });
addEventListener("hashchange", esconderDica);

/** Linha miúda com o caminho dos últimos valores, sem eixo. É só apoio visual: o texto ao lado já traz o número e a variação. */
export function minigrafico(valores) {
  const pontos = valores.map((v, i) => [i, v]).filter(([, v]) => v != null);
  if (pontos.length < 4 || valores.at(-1) == null) return null;
  const vs = pontos.map(([, v]) => v), min = Math.min(...vs), max = Math.max(...vs);
  const x = (i) => 4 + (i / (valores.length - 1)) * 88, y = (v) => (max === min ? 14 : 24 - ((v - min) / (max - min)) * 20);
  const d = pontos.map(([i, v], k) => `${k && pontos[k - 1][0] === i - 1 ? "L" : "M"}${x(i)},${y(v)}`).join("");
  return el("svg", { class: "mini", viewBox: "0 0 96 28", "aria-hidden": "true" },
    el("path", { d, fill: "none", stroke: "var(--s1)", "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }),
    el("circle", { cx: x(valores.length - 1), cy: y(valores.at(-1)), r: 3, fill: "var(--s1)" }));
}

/** `cabeca` é a conclusão; `rotulo`, o nome da medida, vem acima dela e `sub`, abaixo. Ambos aceitam texto ou elemento.
 * `eixo` traz rótulos mais curtos para o eixo, quando os da dica são longos.
 * `largura` é a do desenho: perto da largura na tela, os textos saem no tamanho certo.
 * `ajustado`: o eixo acompanha os valores em vez de começar no zero. Só para linhas: em barras, distorceria.
 * `destaque`: só para barras de uma série. A última fica em cor, as outras em cinza, e todas trazem o valor escrito.
 * `comparada`: posição da barra com que a conclusão compara a última. As duas ficam em cor e com o valor; as outras, em cinza.
 * `cinzas` e `escritos`: posições das barras em cinza e das que levam o valor, quando a escolha vem de fora.
 * `grupos` = [{ de, texto, forte }]: nome de cada trecho das barras, escrito acima dele, no lugar de uma legenda.
 * `notas` = [{ i, texto }], em ordem: o que explica a barra `i`, escrito no alto, com um fio até ela.
 * `fechado`: o gráfico abre dentro de uma lista que já mostra a conclusão, então ela não se repete.
 * `volume` = { nome, valores, f }: barras claras numa faixa própria, abaixo da linha. */
export function grafico({ titulo, rotulo, cabeca, sub, tipo, f, rotulos, eixo = rotulos, series, largura: L = 520, ajustado = false, destaque = false, comparada = null, cinzas = [], escritos = null, grupos = null, notas = [], volume = null, fechado = false }) {
  const todos = series.flatMap((s) => s.valores).filter((v) => v != null);
  const marcas = ajustado ? escala(Math.min(...todos), Math.max(...todos)) : escala(Math.min(0, ...todos), Math.max(0, ...todos));
  const alto = volume ? A + FAIXA_VOLUME : A;
  const topoGrafico = M.t + (grupos ? 22 : 0) + (notas.length ? 18 * notas.length + 4 : 0);
  const [min, max] = [marcas[0], marcas.at(-1)];
  const y = (v) => topoGrafico + (1 - (v - min) / (max - min || 1)) * (A - topoGrafico - M.b);
  const faixa = (L - M.e - M.d) / rotulos.length;
  const cx = (i) => M.e + faixa * (i + 0.5);
  const ult = rotulos.length - 1;

  const svg = el("svg", { viewBox: `0 0 ${L} ${alto}`, role: "img", tabindex: "0",
    "aria-label": `${titulo}. ${[...series, ...(volume ? [volume] : [])].map((s) => `${s.nome}: ${rotulos.map((r, i) => `${r} ${s.valores[i] == null ? "sem dado" : (s.f ?? f)(s.valores[i])}`).join(", ")}`).join(". ")}${notas.map((x) => `. Nota de ${rotulos[x.i]}: ${x.texto}`).join("")}` });
  for (const m of marcas) {
    svg.append(el("line", { x1: M.e, x2: L - M.d, y1: y(m), y2: y(m), stroke: m === 0 ? "var(--eixo)" : "var(--grade)" }),
      el("text", { x: M.e - 8, y: y(m) + 4, "text-anchor": "end" }, f(m).replace(/,0+(?=\D|$)/, "")));
  }
  const pula = destaque ? 1 : Math.ceil(rotulos.length / 6);
  // O período comparado sempre aparece no eixo, porque a conclusão o cita; os vizinhos dão lugar a ele.
  const noEixo = (i) => i === comparada || ((ult - i) % pula === 0 && !(comparada != null && Math.abs(i - comparada) < pula));
  eixo.forEach((r, i) => noEixo(i) && svg.append(el("text", { x: Math.min(cx(i), L - 3.2 * r.length), y: alto - 6, "text-anchor": "middle" }, r)));

  const realce = tipo === "linha"
    ? el("line", { y1: M.t, y2: alto - M.b, stroke: "var(--eixo)", visibility: "hidden" })
    : el("rect", { y: topoGrafico, height: A - topoGrafico - M.b, width: faixa, fill: "var(--lavado)", visibility: "hidden" });
  svg.append(realce);

  if (volume) {
    const base = alto - M.b, topo = A - M.b + 22;
    const maior = Math.max(...volume.valores.filter((v) => v != null));
    const larg = Math.max(1, Math.min(14, faixa * 0.7));
    svg.append(el("line", { x1: M.e, x2: L - M.d, y1: base, y2: base, stroke: "var(--eixo)" }),
      el("text", { x: M.e - 8, y: topo + 4, "text-anchor": "end" }, volume.f(maior)),
      el("text", { x: M.e - 8, y: base, "text-anchor": "end" }, "Volume"));
    volume.valores.forEach((v, i) => { if (v) svg.append(el("rect", { class: "volume", x: cx(i) - larg / 2, width: larg, y: base - (v / maior) * (base - topo), height: (v / maior) * (base - topo) })); });
  }

  if (tipo === "barra") {
    const larg = Math.min(24, (faixa * 0.7 - 2 * (series.length - 1)) / series.length);
    const conjunto = larg * series.length + 2 * (series.length - 1);
    const cinza = (i) => (destaque ? i < ult : comparada != null ? i !== comparada && i !== ult : cinzas.includes(i));
    series.forEach((s, k) => s.valores.forEach((v, i) => {
      if (v) svg.append(el("path", { d: coluna(cx(i) - conjunto / 2 + k * (larg + 2), larg, y(0), y(v)), fill: cinza(i) ? (destaque ? "var(--outros)" : "var(--contexto)") : s.cor, ...(i === comparada && { "fill-opacity": .6 }) }));
    }));
    if (destaque) series[0].valores.forEach((v, i) => i < ult && svg.append(el("text", { x: cx(i), y: v > 0 ? y(v) - 6 : y(0) - 6, "text-anchor": "middle" }, v == null ? "–" : f(v))));
    // Uma linha de texto por nota, acima de todas as barras, para nenhuma ficar por cima de um número.
    // A segunda começa à direita do fio da primeira, que senão cortaria o texto.
    for (const x of notas) svg.append(el("line", { x1: cx(x.i), x2: cx(x.i), y1: 18 + 18 * notas.indexOf(x), y2: y(Math.max(0, series[0].valores[x.i] ?? 0)) - ((escritos ?? [ult, comparada]).includes(x.i) ? 20 : 4), stroke: "var(--tinta2)" }));
    notas.forEach((x, k) => {
      const meia = x.texto.length * 3.2; // metade da largura estimada do texto
      svg.append(el("text", { class: "nota", x: Math.min(Math.max(meia + 2, cx(x.i), k ? cx(notas[k - 1].i) + 6 + meia : 0), L - meia - 2), y: 13 + 18 * k, "text-anchor": "middle" }, x.texto));
    });
    grupos?.forEach((g, k) => {
      if (k) svg.append(el("line", { x1: M.e + faixa * g.de, x2: M.e + faixa * g.de, y1: 6, y2: A - M.b, stroke: "var(--eixo)", "stroke-dasharray": "2 3" }));
      svg.append(el("text", { ...(g.forte && { class: "forte" }), x: k ? L - M.d : M.e, y: 14, "text-anchor": k ? "end" : "start" }, g.texto));
    });
    // Com barras estreitas, o "R$" sai do rótulo para ele não cobrir a barra vizinha: o eixo já traz a unidade.
    const curto = comparada != null && rotulos.length > 6, folga = curto ? 18 : 28;
    if (series.length === 1) for (const i of escritos ?? [ult, ...(comparada != null ? [comparada] : [])]) {
      const v = series[0].valores[i];
      if (v != null) svg.append(el("text", { class: "forte", x: destaque ? cx(i) : Math.max(M.e + (curto ? 12 : folga), Math.min(cx(i), L - M.d - folga)), y: v >= 0 ? y(v) - 6 : y(v) + 14, "text-anchor": "middle" }, curto ? f(v).replace(/R\$\s/, "") : f(v)));
    }
  } else {
    for (const s of series) {
      let d = "";
      s.valores.forEach((v, i) => { if (v != null) d += `${d && s.valores[i - 1] != null ? "L" : "M"}${cx(i)},${y(v)}`; });
      svg.append(el("path", { d, fill: "none", stroke: s.cor, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
      // Pontos isolados (sem vizinhos) não formam linha; o marcador garante que apareçam.
      s.valores.forEach((v, i) => {
        if (v != null && (i === ult || (s.valores[i - 1] == null && s.valores[i + 1] == null))) {
          svg.append(el("circle", { cx: cx(i), cy: y(v), r: 4, fill: s.cor, stroke: "var(--sup)", "stroke-width": 2 }));
        }
      });
    }
    const v = series[0].valores[ult];
    // Com muitos pontos, o rótulo cairia em cima da própria linha.
    if (series.length === 1 && v != null && rotulos.length <= 12) svg.append(el("text", { class: "forte", x: Math.min(cx(ult), L - M.d - 20), y: y(v) - 9, "text-anchor": "middle" }, f(v)));
  }

  let atual = -1;
  const apontar = (i) => {
    atual = Math.max(0, Math.min(ult, i));
    if (tipo === "linha") { realce.setAttribute("x1", cx(atual)); realce.setAttribute("x2", cx(atual)); }
    else realce.setAttribute("x", cx(atual) - faixa / 2);
    realce.setAttribute("visibility", "visible");
    const c = svg.getBoundingClientRect();
    const z = c.width / L;
    mostrarDica(rotulos[atual], series.map((s) => [s.cor, s.valores[atual] == null ? "–" : f(s.valores[atual]), s.nome]).concat(volume ? [["var(--eixo)", volume.valores[atual] == null ? "–" : volume.f(volume.valores[atual]), volume.nome]] : []), { left: c.left + cx(atual) * z, width: 0, top: c.top + M.t * z });
  };
  const sair = () => { realce.setAttribute("visibility", "hidden"); esconderDica(); };
  const doPonteiro = (ev) => {
    const c = svg.getBoundingClientRect();
    apontar(Math.floor((((ev.clientX - c.left) * L) / c.width - M.e) / faixa));
  };
  svg.addEventListener("pointermove", doPonteiro);
  svg.addEventListener("pointerdown", doPonteiro);
  svg.addEventListener("pointerleave", sair);
  svg.addEventListener("blur", sair);
  svg.addEventListener("focus", () => svg.matches(":focus-visible") && apontar(ult));
  svg.addEventListener("keydown", (ev) => {
    const passo = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
    if (passo) { ev.preventDefault(); apontar((atual < 0 ? ult : atual) + passo); }
  });

  return el("div", { class: fechado ? "carta solta" : "carta" }, rotulo ? el("p", { class: "rotulo" }, rotulo) : null, fechado ? null : el("h3", {}, cabeca ?? titulo), sub ? el("p", { class: "sec" }, sub) : null,
    series.length > 1 ? el("div", { class: "legenda" }, ...series.map((s) => el("span", {}, el("i", { class: tipo === "linha" ? "linha" : "", style: `background:${s.cor}` }), s.nome))) : null,
    svg);
}
