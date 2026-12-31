// Dividendos e JCP por ação nos últimos 12 meses, da página de empresas listadas da B3.
// Conta pela data de corte (último dia para ter direito), não pela de pagamento, e antes de impostos.
const URL_B3 = "https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/GetListedSupplementCompany/";
const URL_HISTORICO = "https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/GetListedCashDividends/";
const CONTAM = new Set(["DIVIDENDO", "JRS CAP PROPRIO", "RENDIMENTO"]); // restituição de capital não é lucro distribuído
const FATOR = { DESDOBRAMENTO: (f) => 1 + f / 100, BONIFICACAO: (f) => 1 + f / 100, GRUPAMENTO: (f) => f };

const numero = (x) => Number(x.replaceAll(".", "").replace(",", "."));
const iso = (x) => x.split("/").reverse().join("-");

/** Resposta da B3 -> { proventos, eventos }; null se a empresa não veio. */
export function lerSuplemento(resposta) {
  const r = (typeof resposta === "string" && resposta ? JSON.parse(resposta) : resposta)?.[0];
  if (!r?.code) return null;
  return {
    pregao: r.tradingName?.trim() ?? null,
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

const TIPO = { 3: "ON", 4: "PN", 5: "PNA", 6: "PNB", 11: "UNT" }; // final do código -> nome da classe no histórico da B3

const ATRASO = 5; // dias em que um corte novo pode faltar no serviço do dividend yield

/** Página do histórico da B3 -> [{ tipo, valor, corte }]. */
export const lerHistorico = (pagina) => (pagina?.results ?? []).filter((x) => CONTAM.has(x.corporateAction)).map((x) => ({ tipo: x.typeStock.trim(), valor: numero(x.valueCash), corte: iso(x.lastDatePriorEx) }));

/**
 * Proventos por ação somados por mês da data de corte, nos 24 meses até `hoje`: [{ mes, valor, conta }].
 * `conta` diz se entra nos 12 meses do dividend yield; o mês do limite pode aparecer duas vezes.
 * Null se a soma dos 12 meses não bater com `porAcao`, que vem de outro serviço da B3. Esse outro serviço
 * demora a incluir os cortes mais recentes: se a diferença for só deles, ficam de fora aqui também.
 */
export function proventosPorMes(historico, ticker, eventos, porAcao, hoje) {
  if (!historico || !eventos || porAcao == null) return null;
  const tipo = TIPO[ticker.slice(4)], antes = (anos) => `${hoje.slice(0, 4) - anos}${hoje.slice(4)}`;
  const recente = new Date(Date.parse(hoje) - ATRASO * 864e5).toISOString().slice(0, 10);
  const somar = (linhas) => {
    const meses = new Map();
    for (const x of linhas) {
      if (x.tipo !== tipo || x.corte <= antes(2) || x.corte > hoje) continue;
      const conta = x.corte > antes(1), mes = x.corte.slice(0, 7), chave = `${mes} ${conta ? 1 : 0}`;
      const fator = eventos.filter((e) => e.ex > x.corte).reduce((f, e) => f * e.fator, 1);
      meses.set(chave, { mes, valor: (meses.get(chave)?.valor ?? 0) + x.valor / fator, conta });
    }
    const lista = [...meses].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, x]) => ({ ...x, valor: Math.round(x.valor * 1e4) / 1e4 }));
    const soma = lista.filter((x) => x.conta).reduce((s, x) => s + x.valor, 0);
    return Math.abs(soma - porAcao) <= 0.002 ? lista : null;
  };
  return somar(historico) ?? somar(historico.filter((x) => x.corte < recente));
}

/** Map das quatro letras do código -> histórico de proventos. `pregoes` = [[código, nome de pregão]]. Quem falhar fica de fora, e o log diz qual. */
export async function baixarHistorico(pregoes, { tentativas = 4, pausa = 2000, prazo = 90000 } = {}) {
  const saida = new Map(), fila = [...pregoes], falhas = [], limite = Date.now() + prazo;
  const pedir = async (nome, pagina) => {
    for (let k = 1; ; k++) {
      try {
        const url = URL_HISTORICO + Buffer.from(JSON.stringify({ language: "pt-br", pageNumber: pagina, pageSize: 120, tradingName: nome })).toString("base64");
        const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r.json();
      } catch (e) {
        if (k >= tentativas || Date.now() > limite) throw e;
        await new Promise((ok) => setTimeout(ok, pausa));
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (fila.length) {
      const [raiz, nome] = fila.shift();
      try {
        const lista = [];
        for (let p = 1, total = 1; p <= total; p++) {
          const pagina = await pedir(nome, p);
          // As classes vêm uma depois da outra, então é preciso ler até a última página.
          if (!(pagina?.page?.totalPages > 0)) throw new Error("resposta sem páginas");
          total = pagina.page.totalPages;
          lista.push(...lerHistorico(pagina));
        }
        saida.set(raiz, lista);
      } catch (e) { falhas.push(`${raiz} (${e.message})`); }
    }
  }));
  if (falhas.length) console.warn(`::warning::Sem proventos por mês: ${falhas.join(", ")}`);
  return saida;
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
