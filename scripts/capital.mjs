// Índice de Basileia dos bancos, do IF.data (Banco Central). O balanço da CVM não traz esse número.
// conglomerados.json liga o código CVM ao conglomerado prudencial; banco fora do arquivo fica sem o dado.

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

/** Map código CVM -> { "2026-09-30": 0.1545 }. */
export async function baixarBasileia(conglomerados, anoInicial, hoje = new Date()) {
  const saida = new Map(Object.keys(conglomerados).map((cvm) => [cvm, {}]));
  const codigos = Object.values(conglomerados).map((c) => `CodInst eq '${c}'`).join(" or ");
  const filtro = encodeURIComponent(`(${codigos}) and startswith(NomeColuna,'Índice de Basileia')`);
  const fila = trimestres(anoInicial, hoje);
  let proximo = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (proximo < fila.length) {
      const am = fila[proximo++];
      const url = `${BASE}?@AnoMes=${am}&@T=1&@R='5'&$format=json&$select=CodInst,NomeColuna,Saldo&$filter=${filtro}`;
      for (let tentativa = 1; ; tentativa++) {
        try {
          const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const indices = lerIndices((await r.json()).value);
          const data = new Date(Date.UTC(Math.floor(am / 100), am % 100, 0)).toISOString().slice(0, 10);
          for (const [cvm, c] of Object.entries(conglomerados)) if (indices.get(c) != null) saida.get(cvm)[data] = indices.get(c);
          break;
        } catch (e) {
          if (tentativa >= 3) throw new Error(`IF.data ${am}: ${e.message}`);
          await new Promise((ok) => setTimeout(ok, tentativa * 2000));
        }
      }
    }
  }));
  return saida;
}
