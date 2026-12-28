// P/L e P/VP em cada fim de ano, para comparar a empresa com o próprio passado.
// Preço, quantidade de ações e balanço são da mesma data, então nada precisa de ajuste por desdobramento.
// A CVM só tem a quantidade de ações a partir de 2020: antes disso não há múltiplo, em vez de estimativa.
import { avaliar } from "./cotacoes.mjs";

const RECUO = 10 * 864e5; // o último pregão do ano pode cair alguns dias antes de 31/12

/** [{ balanco, pregao, precoLucro, precoVp }], do ano mais antigo ao último; null com menos de 3 anos. */
export function multiplosPorAno({ ticker, anual, acoes, fechamentos }) {
  if (!anual || !acoes) return null;
  const raiz = ticker.slice(0, 4);
  const anos = anual.datas.map((balanco, i) => {
    const inicio = new Date(Date.parse(balanco) - RECUO).toISOString().slice(0, 10);
    const f = fechamentos.findLast((x) => x.data <= balanco && x.data >= inicio && x.precos[ticker] != null);
    const cotacoes = new Map(Object.entries(f?.precos ?? {}).filter(([t]) => t.startsWith(raiz)).map(([t, preco]) => [t, { preco, data: f.data, volume: 0 }]));
    const r = avaliar({ tickers: [ticker], cotacoes, acoes: acoes.get(balanco), lucro12: anual.valores.lucro[i], patrimonioMil: anual.valores.plControl[i] });
    return { balanco, pregao: f?.data ?? null, precoLucro: r?.precoLucro ?? null, precoVp: r?.precoVp ?? null };
  });
  const tem = (a) => a.precoLucro != null || a.precoVp != null;
  const serie = anos.slice(anos.findIndex(tem));
  return serie.filter(tem).length >= 3 ? serie : null;
}
