// Dividendos e JCP por ação nos últimos 12 meses, da página de empresas listadas da B3.
// Conta pela data de corte (último dia para ter direito), não pela de pagamento, e antes de impostos.
const URL_B3 = "https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/GetListedSupplementCompany/";
const CONTAM = new Set(["DIVIDENDO", "JRS CAP PROPRIO", "RENDIMENTO"]); // restituição de capital não é lucro distribuído
const FATOR = { DESDOBRAMENTO: (f) => 1 + f / 100, BONIFICACAO: (f) => 1 + f / 100, GRUPAMENTO: (f) => f };

const numero = (x) => Number(x.replaceAll(".", "").replace(",", "."));
const iso = (x) => x.split("/").reverse().join("-");

/** Resposta da B3 -> { proventos, eventos }; null se a empresa não veio. */
export function lerSuplemento(resposta) {
  const r = (typeof resposta === "string" && resposta ? JSON.parse(resposta) : resposta)?.[0];
  if (!r?.code) return null;
  return {
    proventos: (r.cashDividends ?? []).filter((x) => CONTAM.has(x.label)).map((x) => ({ isin: x.isinCode, valor: numero(x.rate), corte: iso(x.lastDatePrior) })),
    eventos: (r.stockDividends ?? []).map((x) => ({ isin: x.isinCode, tipo: x.label, fator: numero(x.factor), corte: iso(x.lastDatePrior) })),
  };
}

/**
 * Soma por ação de `isin` com corte nos 12 meses até `hoje` (AAAA-MM-DD), na quantidade de ações de hoje.
 * Zero quer dizer que não distribuiu. Null quer dizer que não dá para saber: evento de outro tipo no
 * período, provento que só aparece num código que já não negocia (a ação pode ter mudado de código) ou
 * resgate de ações em dinheiro, que também é uma forma de distribuir e não aparece por ação. O resgate
 * de recibo de subscrição (ISIN com R na sétima letra) só o transforma em ação, então não conta.
 */
export function proventosPorAcao(dados, isin, negociados, hoje) {
  if (!dados || !isin) return null;
  const inicio = `${hoje.slice(0, 4) - 1}${hoje.slice(4)}`;
  const vale = (x) => x.corte > inicio && x.corte <= hoje;
  if (dados.eventos.some((x) => /^RESG/.test(x.tipo) && x.isin[6] === "A" && vale(x))) return null;
  const eventos = dados.eventos.filter((x) => x.isin === isin && vale(x));
  if (eventos.some((x) => !FATOR[x.tipo] || !(x.fator > 0))) return null;
  const meus = dados.proventos.filter((x) => x.isin === isin && vale(x));
  const datas = new Set(meus.map((x) => x.corte));
  if (dados.proventos.some((x) => vale(x) && !negociados.has(x.isin) && !datas.has(x.corte))) return null;
  const soma = meus.reduce((s, x) => s + x.valor / eventos.filter((e) => e.corte >= x.corte).reduce((f, e) => f * FATOR[e.tipo](e.fator), 1), 0);
  return Math.round(soma * 1e4) / 1e4;
}

/**
 * Map das quatro letras do código -> dados. Empresa que falhar fica de fora, e o log diz qual.
 * No GitHub, a B3 já deixou os primeiros pedidos sem resposta por mais de um minuto. Por isso quem
 * falha volta para o fim da fila, em vez de insistir na hora. `prazo` evita travar a publicação.
 */
export async function baixarProventos(raizes, { pausa = 2000, prazo = 300000, tentativas = 6 } = {}) {
  const saida = new Map();
  const falhas = new Map(); // código -> { vezes, motivo }
  const fila = [...new Set(raizes)];
  const total = fila.length, limite = Date.now() + prazo;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (fila.length && Date.now() < limite) {
      const raiz = fila.shift();
      try {
        const url = URL_B3 + Buffer.from(JSON.stringify({ issuingCompany: raiz, language: "pt-br" })).toString("base64");
        const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const texto = await r.text(); // vazio: código que a B3 não lista mais
        const dados = texto.trim() ? lerSuplemento(JSON.parse(texto)) : null;
        if (dados) saida.set(raiz, dados);
        falhas.delete(raiz);
      } catch (e) {
        const vezes = (falhas.get(raiz)?.vezes ?? 0) + 1;
        falhas.set(raiz, { vezes, motivo: e.message });
        if (vezes < tentativas) fila.push(raiz);
        await new Promise((ok) => setTimeout(ok, pausa));
      }
    }
  }));
  const fora = [...new Set([...falhas.keys(), ...fila])];
  if (fora.length) console.warn(`::warning::Sem proventos por ação: ${fora.map((x) => `${x} (${falhas.get(x)?.motivo ?? "fim do prazo"})`).join(", ")}`);
  if (saida.size < total / 2) throw new Error(`B3 devolveu proventos de só ${saida.size} de ${total} empresas`);
  return saida;
}
