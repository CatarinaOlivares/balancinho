const num = (v, min, max) => v.toLocaleString("pt-BR", { minimumFractionDigits: min, maximumFractionDigits: max });

/** Recebe milhares de reais e devolve algo como "R$ 10,9 bi". */
export function abreviado(mil) {
  const a = Math.abs(mil);
  const s = mil < 0 ? "–" : "";
  const [v, un] = a >= 999.5e6 ? [a / 1e9, " tri"] : a >= 999.5e3 ? [a / 1e6, " bi"] : a >= 999.5 ? [a / 1e3, " mi"] : [a, a ? " mil" : ""];
  const casas = v >= 100 || !v ? 0 : 1;
  return `${s}R$ ${num(v, casas && un === " tri" ? 2 : casas, casas && un === " tri" ? 2 : casas)}${un}`;
}
export const pct = (v) => `${v < 0 ? "–" : ""}${num(Math.abs(v * 100), 1, 1)}%`;
export const pct2 = (v) => `${num(v * 100, 2, 2)}%`;
export const variacao = (v) => `${v > 0 ? "+" : ""}${pct(v)}`;
export const reais = (v) => `R$ ${num(v, 2, 2)}`;
export const multiplo = (v) => num(v, 2, 2);
export const vezes = (v) => `${v < 0 ? "–" : ""}${num(Math.abs(v), 1, 1)}x`;

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** 2026-09-30 -> 3T26; meses que não fecham trimestre civil -> ago/26; anual -> 2025 ou mar/26. */
export function periodo(data, anual = false) {
  if (!data) return "–";
  const [a, m] = data.split("-");
  if (anual && +m === 12) return a;
  return !anual && m % 3 === 0 ? `${m / 3}T${a.slice(2)}` : `${MESES[m - 1]}/${a.slice(2)}`;
}

/** 2026-09-30 -> set/26 */
export const mesAno = (data) => `${MESES[data.slice(5, 7) - 1]}/${data.slice(2, 4)}`;

/** Marcas redondas de um eixo que cobre de `min` a `max`. */
export function escala(min, max) {
  const bruto = (max - min || 1) / 4;
  const p = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].find((x) => x * p >= bruto) * p;
  const marcas = [];
  for (let k = Math.floor(min / passo + 1e-9); k <= Math.ceil(max / passo - 1e-9); k++) marcas.push(k * passo);
  return marcas;
}

/** Letra que ocupa o lugar do logo: a primeira do nome, sem "Banco", "Companhia" e afins. */
export function inicial(nome) {
  const semPrefixo = nome.replace(/^((banco|bco|companhia|cia|empresa|grupo)\b\.?\s*|(d[aeo]s?|e)\s+)+/i, "");
  return ((semPrefixo || nome).match(/[\p{L}\d]/u)?.[0] ?? "?").toUpperCase();
}

/** Evita que "R$ 47,7 bi" se parta no fim da linha. */
export const semQuebra = (x) => (typeof x === "string" ? x.replace(/R\$ (?=\d)/g, "R$\u00a0").replace(/(\d) (?=(?:mil|mi|bi|tri)\b)/g, "$1\u00a0") : x);

/** Cria elementos sem innerHTML: os nomes vêm de arquivos externos. */
export function el(tag, atributos = {}, ...filhos) {
  const svg = ["svg", "g", "path", "line", "text", "circle", "rect"].includes(tag);
  const n = svg ? document.createElementNS("http://www.w3.org/2000/svg", tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(atributos)) n.setAttribute(k, v);
  n.append(...filhos.filter((f) => f != null).map(semQuebra));
  return n;
}
