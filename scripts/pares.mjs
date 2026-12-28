// Comparação entre empresas do mesmo tipo. Os grupos ficam em pares.json, na ordem em que aparecem na página.

const DO_BALANCO = ["roe", "basileia", "inadimplencia"];
const DO_PRECO = { precoVp: (c) => c.precoVp, precoLucro: (c) => c.precoLucro, dividendYield: (c) => c.dividendos?.rendimento };
const TRIMESTRES = 5; // mais antigo que isso, o dado já não serve para comparar

/** Trimestre mais recente com o dado de mais empresas: um balanço atrasado não mistura trimestres. */
function mesmoTrimestre(empresas, medida) {
  const serie = (e) => new Map(e.trimestral.datas.map((d, i) => [d, e.trimestral.razoes[medida]?.[i] ?? null]));
  const series = empresas.map(serie);
  const datas = [...new Set(series.flatMap((s) => [...s.keys()]))].sort().slice(-TRIMESTRES).reverse();
  const tem = (d) => series.filter((s) => s.get(d) != null).length;
  const data = datas.reduce((a, b) => (tem(b) > tem(a) ? b : a), datas[0]);
  return { data, valores: series.map((s) => s.get(data) ?? null) };
}

/** Grupo e empresas geradas (Map código CVM -> dados) -> comparação, ou null com menos de duas empresas. */
export function compararPares(grupo, geradas) {
  const presentes = grupo.empresas.filter(([cvm]) => geradas.has(cvm));
  if (presentes.length < 2) return null;
  const dados = presentes.map(([cvm]) => geradas.get(cvm));
  const medidas = {};
  for (const m of DO_BALANCO) medidas[m] = mesmoTrimestre(dados, m);
  for (const [m, ler] of Object.entries(DO_PRECO)) medidas[m] = { valores: dados.map((e) => (e.cotacao && ler(e.cotacao)) ?? null) };
  // Uma empresa sozinha não é comparação.
  for (const m in medidas) if (medidas[m].valores.filter((v) => v != null).length < 2) delete medidas[m];
  return { titulo: grupo.titulo, membros: grupo.membros, medidas, precoEm: dados.map((e) => e.cotacao?.data ?? "").sort().at(-1) || null,
    empresas: presentes.map(([cvm, nome], i) => ({ id: cvm, nome, ticker: dados[i].cotacao?.principal ?? dados[i].tickers[0], balanco: dados[i].trimestral.datas.at(-1) })) };
}
