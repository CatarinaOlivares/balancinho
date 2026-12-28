// Preço de fechamento, dos arquivos diários de séries históricas da B3.
import { lerZip } from "./zip.mjs";

const BASE = "https://bvmf.bmfbovespa.com.br/InstDados/SerHist/COTAHIST_D";
const DIAS = 14; // olha para trás para achar ações que não negociam todo dia

export async function baixarDia(d) {
  const nome = [d.getUTCDate(), d.getUTCMonth() + 1].map((n) => String(n).padStart(2, "0")).join("") + d.getUTCFullYear();
  for (let tentativa = 1; ; tentativa++) {
    try {
      const r = await fetch(`${BASE}${nome}.ZIP`, { signal: AbortSignal.timeout(30000) });
      if (r.status === 404) return null; // fim de semana, feriado ou arquivo ainda não publicado
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return Object.values(lerZip(Buffer.from(await r.arrayBuffer())))[0].toString("latin1");
    } catch (e) {
      if (tentativa >= 3) throw new Error(`B3 ${nome}: ${e.message}`);
      await new Promise((ok) => setTimeout(ok, tentativa * 3000));
    }
  }
}

/**
 * Devolve Map código -> { preco, data, isin, volume }: último preço e volume somado do período.
 * `evento` só existe se a B3 marcou desdobramento, bonificação (EB) ou grupamento (EG): é o primeiro dia da marca.
 */
export function lerPregao(texto, mapa = new Map()) {
  for (const l of texto.split("\n")) {
    if (l.slice(0, 2) !== "01" || l.slice(24, 27) !== "010") continue; // só mercado à vista
    const codigo = l.slice(12, 24).trim();
    const data = `${l.slice(2, 6)}-${l.slice(6, 8)}-${l.slice(8, 10)}`;
    const preco = +l.slice(108, 121) / 100 / (+l.slice(210, 217) || 1);
    const volume = +l.slice(170, 188) / 100;
    const c = mapa.get(codigo) ?? { data: "", volume: 0 };
    if (data > c.data) Object.assign(c, { preco, data, isin: l.slice(230, 242) });
    c.volume += volume;
    if (/\sE[A-Z]?[BG]/.test(l.slice(39, 49)) && !(c.evento <= data)) c.evento = data;
    mapa.set(codigo, c);
  }
  return mapa;
}

export async function baixarCotacoes(hoje = Date.now()) {
  const mapa = new Map();
  const dias = Array.from({ length: DIAS }, (_, i) => new Date(hoje - i * 864e5)).filter((d) => d.getUTCDay() % 6);
  for (let i = 0; i < dias.length; i += 3) {
    for (const t of await Promise.all(dias.slice(i, i + 3).map(baixarDia))) if (t) lerPregao(t, mapa);
  }
  if (mapa.size < 300) throw new Error("B3 não devolveu cotações suficientes");
  return mapa;
}

/**
 * Algumas empresas informam a quantidade de ações em milhares, outras em unidades.
 * Decide pelo lucro por ação publicado; sem ele, pela única escala que dá um P/VP plausível.
 * Devolve 1, 1000 ou null (não dá para saber).
 */
export function escalaAcoes({ acoes, lucroMil, lucroPorAcao, valorBruto, patrimonioMil }) {
  if (lucroPorAcao && lucroMil && acoes > 0) {
    const razao = (lucroMil * 1000) / lucroPorAcao / acoes;
    if (razao > 0.4 && razao < 2.5) return 1;
    if (razao > 400 && razao < 2500) return 1000;
  }
  if (!(patrimonioMil > 0) || !(valorBruto > 0)) return null;
  const possiveis = [1, 1000].filter((f) => {
    const pvp = (valorBruto * f) / (patrimonioMil * 1000);
    return pvp > 0.1 && pvp < 15;
  });
  return possiveis.length === 1 ? possiveis[0] : null;
}

/** Junta preços e número de ações. `acoes` = { on, pn } já sem as ações em tesouraria. */
export function avaliar({ tickers, cotacoes, acoes, lucroMil, lucroPorAcao, lucro12, patrimonioMil }) {
  const raiz = tickers[0]?.slice(0, 4);
  if (!raiz) return null;
  const codigos = new Set(tickers);
  for (const n of [3, 4, 5, 6, 7, 8]) if (cotacoes.has(raiz + n)) codigos.add(raiz + n);
  const precos = [...codigos].filter((t) => cotacoes.has(t)).map((t) => ({ t, ...cotacoes.get(t) })).sort((a, b) => b.volume - a.volume);
  if (!precos.length) return null;
  const r = { principal: precos[0].t, preco: precos[0].preco, data: precos[0].data,
    precos: precos.map(({ t, preco, data }) => ({ t, preco, data })), valorMercado: null, precoLucro: null, precoVp: null };
  // BDR representa ações de empresa estrangeira em proporção que a CVM não informa: só o preço.
  if (tickers.some((t) => /3[1-9]$/.test(t)) || !acoes) return r;
  const on = precos.find((p) => p.t === raiz + 3)?.preco;
  const pn = precos.find((p) => /^[4-8]$/.test(p.t.slice(4)))?.preco;
  if (on == null && pn == null) return r;
  const bruto = acoes.on * (on ?? pn) + acoes.pn * (pn ?? on);
  const escala = escalaAcoes({ acoes: acoes.on + acoes.pn, lucroMil, lucroPorAcao, valorBruto: bruto, patrimonioMil });
  if (!escala || !(bruto > 0)) return r;
  r.valorMercado = Math.round((bruto * escala) / 1000);
  const razao = (b) => (b > 0 ? Math.round((r.valorMercado / b) * 100) / 100 : null);
  r.precoLucro = razao(lucro12);
  r.precoVp = razao(patrimonioMil);
  return r;
}
