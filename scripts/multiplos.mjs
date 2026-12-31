// P/L e P/VP em cada fim de ano, para comparar a empresa com o próprio passado.
// Preço, quantidade de ações e balanço são da mesma data, então quase nada precisa de ajuste por desdobramento.
// A exceção: o balanço de dezembro é entregue até março, e a empresa pode já informar as ações desdobradas.
// A CVM só tem a quantidade de ações a partir de 2020: antes disso não há múltiplo, em vez de estimativa.
import { avaliar } from "./cotacoes.mjs";

const RECUO = 10 * 864e5; // o último pregão do ano pode cair alguns dias antes de 31/12
const ENTREGA = 120 * 864e5; // prazo para o evento posterior ao balanço já aparecer nele
// A CVM soma as ações preferenciais de todas as classes. Quem teve mais de uma na bolsa entra aqui com a
// mais negociada, a que dá preço ao conjunto; fora daqui, com duas classes no mesmo dia, não há múltiplo.
const PN_PRINCIPAL = { CPLE: "CPLE6", AXIA: "AXIA6" };

const total = (a) => a.on + a.pn;

/** Fator de um evento posterior ao balanço que a quantidade de ações informada já inclui; 1 se não houver. */
function fatorAntecipado(balanco, acoes, eventos) {
  const antes = [...acoes.keys()].filter((d) => d < balanco).sort().at(-1);
  if (!antes || !acoes.has(balanco)) return 1;
  const limite = new Date(Date.parse(balanco) + ENTREGA).toISOString().slice(0, 10);
  const cresceu = total(acoes.get(balanco)) / total(acoes.get(antes));
  return eventos.find((e) => e.ex > balanco && e.ex <= limite && Math.abs(cresceu / e.fator - 1) < 0.01)?.fator ?? 1;
}

/** Preços do dia de uma empresa, com uma só classe de preferencial; null se não der para escolher. */
function precosDaEmpresa(precos, raiz) {
  const todos = Object.entries(precos).filter(([t]) => t.startsWith(raiz));
  const pn = todos.filter(([t]) => /^[4-8]$/.test(t.slice(4))).map(([t]) => t);
  if (pn.length < 2) return todos;
  return pn.includes(PN_PRINCIPAL[raiz]) ? todos.filter(([t]) => !pn.includes(t) || t === PN_PRINCIPAL[raiz]) : null;
}

/** [{ balanco, pregao, precoLucro, precoVp }], do ano mais antigo ao último; null com menos de 3 anos. */
export function multiplosPorAno({ ticker, anual, acoes, fechamentos, eventos = [] }) {
  if (!anual || !acoes) return null;
  const raiz = ticker.slice(0, 4);
  const anos = anual.datas.map((balanco, i) => {
    const inicio = new Date(Date.parse(balanco) - RECUO).toISOString().slice(0, 10);
    const f = fechamentos.findLast((x) => x.data <= balanco && x.data >= inicio && x.precos[ticker] != null);
    const fator = fatorAntecipado(balanco, acoes, eventos);
    const cotacoes = new Map(precosDaEmpresa(f?.precos ?? {}, raiz)?.map(([t, preco]) => [t, { preco: preco / fator, data: f.data, volume: 0 }]));
    const r = avaliar({ tickers: [ticker], cotacoes, acoes: acoes.get(balanco), lucro12: anual.valores.lucro[i], patrimonioMil: anual.valores.plControl[i] });
    return { balanco, pregao: f?.data ?? null, precoLucro: r?.precoLucro ?? null, precoVp: r?.precoVp ?? null };
  });
  const tem = (a) => a.precoLucro != null || a.precoVp != null;
  const serie = anos.slice(anos.findIndex(tem));
  return serie.filter(tem).length >= 3 ? serie : null;
}
