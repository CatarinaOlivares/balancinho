// Comparação entre empresas do mesmo tipo. Os grupos ficam em pares.json, na ordem em que aparecem na página.
import { dividir } from "./calculo.mjs";

const arred = (v) => (v == null ? null : Math.round(v * 1e4) / 1e4);
const razao = (nome) => (t, i) => t.razoes[nome]?.[i] ?? null;
// Medida que o grupo não tem some sozinha: banco não tem EBITDA, e elétrica não tem Basileia.
const DO_BALANCO = {
  roe: razao("roe"), basileia: razao("basileia"), inadimplencia: razao("inadimplencia"), dividaEbitda: razao("dividaEbitda"),
  margemEbitda: (t, i) => arred(dividir(t.valores?.ebitda12?.[i] ?? null, t.valores?.receita12?.[i] ?? null)), // 12 meses: a chuva e o calor mudam cada trimestre
};
const DO_PRECO = { precoVp: (c) => c.precoVp, precoLucro: (c) => c.precoLucro, dividendYield: (c) => c.dividendos?.rendimento };
const TRIMESTRES = 5; // mais antigo que isso, o dado já não serve para comparar

/** Trimestre mais recente com o dado de mais empresas: um balanço atrasado não mistura trimestres. */
function mesmoTrimestre(empresas, ler) {
  const serie = (e) => new Map(e.trimestral.datas.map((d, i) => [d, ler(e.trimestral, i)]));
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
  for (const [m, ler] of Object.entries(DO_BALANCO)) medidas[m] = mesmoTrimestre(dados, ler);
  for (const [m, ler] of Object.entries(DO_PRECO)) medidas[m] = { valores: dados.map((e) => (e.cotacao && ler(e.cotacao)) ?? null) };
  // Uma empresa sozinha não é comparação.
  for (const m in medidas) if (medidas[m].valores.filter((v) => v != null).length < 2) delete medidas[m];
  return { titulo: grupo.titulo, membros: grupo.membros, nota: grupo.nota ?? null, medidas, precoEm: dados.map((e) => e.cotacao?.data ?? "").sort().at(-1) || null,
    empresas: presentes.map(([cvm, nome], i) => ({ id: cvm, nome, ticker: dados[i].cotacao?.principal ?? dados[i].tickers[0], balanco: dados[i].trimestral.datas.at(-1) })) };
}
