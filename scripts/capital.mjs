// Índice de Basileia e inadimplência dos bancos, do IF.data (Banco Central). O balanço da CVM não traz esses números.
// conglomerados.json liga o código CVM ao conglomerado prudencial; banco fora do arquivo fica sem o dado.
// banco-central.json guarda os trimestres já baixados: valem para o passado e para quando o serviço falha.

const BASE = "https://olinda.bcb.gov.br/olinda/servico/IFDATA/versao/v1/odata/IfDataValores(AnoMes=@AnoMes,TipoInstituicao=@T,Relatorio=@R)";

/** Fins de trimestre, em AAAAMM, de janeiro de `anoInicial` até `hoje`. */
export function trimestres(anoInicial, hoje) {
  const limite = hoje.getUTCFullYear() * 100 + hoje.getUTCMonth() + 1;
  const lista = [];
  for (let a = anoInicial; a <= hoje.getUTCFullYear(); a++) for (const m of [3, 6, 9, 12]) if (a * 100 + m < limite) lista.push(a * 100 + m);
  return lista;
}

/** Linhas do IF.data -> Map conglomerado -> índice. Repetição igual é comum; valores diferentes viram null. */
export function lerIndices(linhas) {
  const r = new Map();
  for (const { CodInst, Saldo } of linhas) {
    const v = Saldo == null || Saldo === "" ? NaN : Number(Saldo);
    if (!(v > 0 && v < 1)) continue;
    const x = Math.round(v * 1e4) / 1e4;
    r.set(CodInst, r.has(CodInst) && r.get(CodInst) !== x ? null : x);
  }
  return r;
}

/**
 * Linhas do IF.data -> Map conglomerado -> inadimplência ÷ carteira total. O Banco Central conta a dívida
 * inteira quando uma parcela atrasa mais de 90 dias, então o número difere do que cada banco divulga.
 */
export function lerInadimplencia(linhas) {
  const r = new Map();
  for (const cod of new Set(linhas.map((l) => l.CodInst))) {
    const unico = (nome) => {
      const v = new Set(linhas.filter((l) => l.CodInst === cod && l.NomeColuna.trim() === nome && l.Saldo != null && l.Saldo !== "").map((l) => Number(l.Saldo)));
      return v.size === 1 ? [...v][0] : null;
    };
    const [atraso, total] = [unico("Inadimplência"), unico("Total Geral")];
    if (atraso >= 0 && atraso != null && total > 0 && atraso <= total) r.set(cod, Math.round((atraso / total) * 1e4) / 1e4);
  }
  return r;
}

export const baixarBasileia = (conglomerados, anoInicial, opcoes) =>
  baixarSerie(conglomerados, anoInicial, { relatorio: 5, colunas: "startswith(NomeColuna,'Índice de Basileia')", ler: lerIndices }, opcoes);

/** O relatório por carteiras começa em março de 2025. */
export const baixarInadimplencia = (conglomerados, opcoes) =>
  baixarSerie(conglomerados, 2025, { relatorio: 16, colunas: "(startswith(NomeColuna,'Inadimplência') or startswith(NomeColuna,'Total Geral'))", ler: lerInadimplencia }, opcoes);

const RECENTES = 4; // trimestres pedidos sempre, porque o Banco Central ainda pode corrigi-los
const fimDoTrimestre = (am) => new Date(Date.UTC(Math.floor(am / 100), am % 100, 0)).toISOString().slice(0, 10);

/** Trimestres a pedir: os recentes e os que não estão guardados. Banco sem nada guardado pede todos. */
export function aPedir(todos, conglomerados, salvos) {
  const bancos = Object.keys(conglomerados);
  if (bancos.some((cvm) => !salvos[cvm])) return todos;
  return todos.filter((am, k) => k >= todos.length - RECENTES || !bancos.some((cvm) => salvos[cvm][fimDoTrimestre(am)] != null));
}

/**
 * { serie: Map código CVM -> { "2026-09-30": 0.1545 }, falhas: ["202609: HTTP 500"] }.
 * Trimestre que falha fica com o valor guardado ou, se não houver, sem dado. Os outros não são afetados.
 */
async function baixarSerie(conglomerados, anoInicial, { relatorio, colunas, ler }, { hoje = new Date(), salvos = {}, pedir = fetch, espera = 2000 } = {}) {
  const serie = new Map(Object.keys(conglomerados).map((cvm) => [cvm, { ...salvos[cvm] }]));
  const falhas = [];
  const codigos = Object.values(conglomerados).map((c) => `CodInst eq '${c}'`).join(" or ");
  const filtro = encodeURIComponent(`(${codigos}) and ${colunas}`);
  const fila = aPedir(trimestres(anoInicial, hoje), conglomerados, salvos);
  let proximo = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (proximo < fila.length) {
      const am = fila[proximo++];
      const url = `${BASE}?@AnoMes=${am}&@T=1&@R='${relatorio}'&$format=json&$select=CodInst,NomeColuna,Saldo&$filter=${filtro}`;
      for (let tentativa = 1; ; tentativa++) {
        try {
          const r = await pedir(url, { signal: AbortSignal.timeout(30000) });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const indices = ler((await r.json()).value);
          for (const [cvm, c] of Object.entries(conglomerados)) if (indices.get(c) != null) serie.get(cvm)[fimDoTrimestre(am)] = indices.get(c);
          break;
        } catch (e) {
          if (tentativa >= 3) { falhas.push(`${am}: ${e.message}`); break; }
          await new Promise((ok) => setTimeout(ok, tentativa * espera));
        }
      }
    }
  }));
  return { serie, falhas };
}
