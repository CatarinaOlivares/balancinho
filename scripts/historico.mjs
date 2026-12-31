// Preços de até 10 anos, ajustados por desdobramentos e bonificações: por dia nos últimos 3 meses,
// por semana até 2 anos e por mês até 10 anos. A B3 publica o preço do dia, sem ajuste. Os eventos
// ficam em desdobramentos.json, pelas quatro letras do código; empresa fora do arquivo não foi
// conferida e fica sem histórico.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { baixarDia, lerPregao } from "./cotacoes.mjs";

const DIA = 864e5;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Empresa que trocou de código: os preços e volumes do antigo passam para o novo. `trocas` = { ISAE4: "TRPL4" }. */
export function juntarCodigos(fechamentos, trocas) {
  const mover = (x) => {
    if (!x) return x;
    const y = { ...x };
    for (const [novo, antigo] of Object.entries(trocas)) if (antigo in y) { y[novo] ??= y[antigo]; delete y[antigo]; }
    return y;
  };
  const nomeNovo = new Map(Object.entries(trocas).map(([novo, antigo]) => [antigo, novo]));
  return fechamentos.map((f) => ({ ...f, precos: mover(f.precos), volumes: mover(f.volumes), marcados: f.marcados.map((t) => nomeNovo.get(t) ?? t) }));
}

/** Traz um preço antigo para a quantidade de ações de hoje. Não desconta proventos. */
export function ajustar(preco, data, eventos) {
  if (preco == null) return null;
  const fator = eventos.filter((e) => e.ex > data).reduce((f, e) => f * e.fator, 1);
  return Math.round((preco / fator) * 100) / 100;
}

/** A B3 marcou um evento que não está em desdobramentos.json? */
export function eventoSemRegistro(marcadoEm, eventos) {
  if (!marcadoEm) return false;
  const limite = iso(Date.parse(marcadoEm) - 120 * DIA);
  return !eventos.some((e) => e.ex <= marcadoEm && e.ex >= limite);
}

/** Série [{ data, preco }], do mais antigo ao último fechamento; null se não for confiável. */
export function historicoDe(ticker, fechamentos, eventos, atual) {
  if (!eventos || !atual) return null;
  const marcas = [atual.evento, ...fechamentos.filter((f) => f.marcados.includes(ticker)).map((f) => f.data)];
  if (marcas.some((m) => eventoSemRegistro(m, eventos))) return null;
  const serie = fechamentos.filter((f) => f.precos[ticker] != null && f.data < atual.data)
    .map((f) => ({ data: f.data, preco: ajustar(f.precos[ticker], f.data, eventos) }));
  return serie.length ? [...serie, { data: atual.data, preco: atual.preco }] : null;
}

/** Períodos a buscar, como [último dia, quantos dias recuar até achar um pregão]. Depois de `volumeAte`, todos os dias. */
export function calendario(hoje, volumeAte = null) {
  const lista = [];
  const [a, m] = [hoje.getUTCFullYear(), hoje.getUTCMonth()];
  const base = Date.UTC(a, m, hoje.getUTCDate());
  const diario = Math.min(base - 95 * DIA, volumeAte ? Date.parse(volumeAte) + DIA : Infinity), semanal = Date.UTC(a - 2, m, 1);
  for (let k = 121; k >= 24; k--) lista.push([Date.UTC(a, m - k + 1, 0), 10]);
  for (let d = semanal; d < diario; d += DIA) if (new Date(d).getUTCDay() === 5) lista.push([d, 5]);
  // Os múltiplos por ano usam o último pregão de dezembro, que a série semanal pode pular.
  for (const ano of [a - 2, a - 1]) lista.push([Date.UTC(ano, 11, 31), 10]);
  for (let d = diario; d < base; d += DIA) lista.push([d, 1]);
  return lista;
}

/** Fechamentos de todas as ações em cada período. Pregão passado não muda, então o cache não vence. */
export async function baixarFechamentos(arquivo, volumes = null, hoje = new Date()) {
  const antigos = existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, "utf8")) : {};
  const usados = {};
  const volumeAte = volumes?.datas.at(-1) ?? null;
  // Cache antigo pode não ter o volume dos dias que faltam em volumes.json.
  const serve = (data) => data in antigos && (!antigos[data] || !volumeAte || data <= volumeAte || antigos[data].volumes);
  const doDia = async (ms) => {
    if (new Date(ms).getUTCDay() % 6 === 0) return null;
    const data = iso(ms);
    if (!(data in usados)) usados[data] = serve(data) ? antigos[data] : baixarDia(new Date(ms)).then((texto) => {
      if (!texto) return null;
      const pregao = [...lerPregao(texto)];
      return { data, precos: Object.fromEntries(pregao.map(([t, c]) => [t, c.preco])), marcados: pregao.filter(([, c]) => c.evento).map(([t]) => t),
        volumes: Object.fromEntries(pregao.filter(([t]) => volumes?.tickers[t]).map(([t, c]) => [t, Math.round(c.volume / 1000)])) };
    });
    return (usados[data] = await usados[data]);
  };
  const periodos = calendario(hoje, volumeAte);
  let proximo = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (proximo < periodos.length) {
      const [fim, recuo] = periodos[proximo++];
      for (let i = 0; i < recuo; i++) if (await doDia(fim - i * DIA)) break;
    }
  }));
  // Sem pregão pode ser arquivo ainda não publicado: nos últimos dias, tenta de novo na próxima vez.
  const recente = iso(hoje.getTime() - 7 * DIA);
  writeFileSync(arquivo, JSON.stringify(Object.fromEntries(Object.entries(usados).filter(([d, x]) => x || d < recente))));
  return Object.values(usados).filter(Boolean).sort((x, y) => (x.data < y.data ? -1 : 1));
}
