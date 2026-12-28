// Volume negociado por dia, semana e mês, em milhares de reais. O passado fica em volumes.json
// (feito por gerar-volumes.mjs); os dias seguintes vêm dos pregões que o histórico de preços já baixa.
import { GRUPO } from "../site/leitura.js";

const GUARDAR = { dia: 100, semana: 110, mes: 122 }; // o bastante para 3 meses, 2 anos e 10 anos

/** { dia: { "2026-12-23": 1500 }, semana: {…}, mes: {…} }; null se o código não está em volumes.json. */
export function volumesDe(ticker, base, fechamentos) {
  const s = base?.tickers[ticker];
  if (!s) return null;
  const novos = fechamentos.filter((f) => f.data > base.datas.at(-1) && f.volumes?.[ticker] != null).map((f) => [f.data, f.volumes[ticker]]);
  const dias = [...base.datas.map((d, i) => [d, s[i]]), ...novos].filter(([, v]) => v != null);
  return Object.fromEntries(Object.entries(GUARDAR).map(([por, n]) => {
    const soma = new Map();
    for (const [d, v] of dias) soma.set(GRUPO[por](d), (soma.get(GRUPO[por](d)) ?? 0) + v);
    return [por, Object.fromEntries([...soma].slice(-n))];
  }));
}
