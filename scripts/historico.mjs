// Preço de fim de mês dos últimos 5 anos, ajustado por desdobramentos e bonificações.
// A B3 publica o preço do dia, sem ajuste. Os eventos ficam em desdobramentos.json, pelas
// quatro letras do código; empresa fora do arquivo não foi conferida e fica sem histórico.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { baixarDia, lerPregao } from "./cotacoes.mjs";

const MESES = 60;

/** Traz um preço antigo para a quantidade de ações de hoje. Não desconta proventos. */
export function ajustar(preco, data, eventos) {
  if (preco == null) return null;
  const fator = eventos.filter((e) => e.ex > data).reduce((f, e) => f * e.fator, 1);
  return Math.round((preco / fator) * 100) / 100;
}

/** A B3 marcou um evento recente que ainda não está em desdobramentos.json? */
export function eventoSemRegistro(marcadoEm, eventos) {
  if (!marcadoEm) return false;
  const limite = new Date(Date.parse(marcadoEm) - 60 * 864e5).toISOString().slice(0, 10);
  return !eventos.some((e) => e.ex <= marcadoEm && e.ex >= limite);
}

/** Série [{ data, preco }] com um ponto por mês e o último fechamento; null se não for confiável. */
export function historicoDe(ticker, fechamentos, eventos, atual) {
  if (!eventos || !atual || eventoSemRegistro(atual.evento, eventos)) return null;
  const serie = fechamentos.map(({ data, precos }) => ({ data, preco: ajustar(precos[ticker] ?? null, data, eventos) }));
  while (serie.length && serie[0].preco == null) serie.shift();
  return serie.length ? [...serie, { data: atual.data, preco: atual.preco }] : null;
}

async function fechamentoDoMes(ano, mes) {
  const fim = Date.UTC(ano, mes + 1, 0);
  for (let i = 0; i < 10; i++) {
    const d = new Date(fim - i * 864e5);
    if (d.getUTCDay() % 6 === 0) continue;
    const texto = await baixarDia(d);
    if (texto) return { data: d.toISOString().slice(0, 10), precos: Object.fromEntries([...lerPregao(texto)].map(([t, c]) => [t, c.preco])) };
  }
  throw new Error(`Sem pregão no fim de ${mes + 1}/${ano}`);
}

/** Último pregão de cada um dos 60 meses já encerrados. Mês encerrado não muda, então o cache não vence. */
export async function baixarFechamentos(arquivo, hoje = new Date()) {
  const guardados = existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, "utf8")) : {};
  const meses = Array.from({ length: MESES }, (_, i) => new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - MESES + i, 1)));
  const id = (d) => d.toISOString().slice(0, 7);
  const faltam = meses.filter((d) => !guardados[id(d)]);
  for (let i = 0; i < faltam.length; i += 6) {
    await Promise.all(faltam.slice(i, i + 6).map(async (d) => { guardados[id(d)] = await fechamentoDoMes(d.getUTCFullYear(), d.getUTCMonth()); }));
  }
  if (faltam.length) writeFileSync(arquivo, JSON.stringify(guardados));
  return meses.map((d) => guardados[id(d)]);
}
