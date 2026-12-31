// Monta scripts/volumes.json: volume negociado por dia, em milhares de reais, desde dez/2016.
// Pregão passado não muda, então roda uma vez por empresa nova: node scripts/gerar-volumes.mjs BBAS3 ITUB4
// Baixa cerca de 2.500 arquivos da B3. Depois disso, `npm run atualizar` busca só os dias que faltam.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { baixarDia, lerPregao } from "./cotacoes.mjs";

const ARQUIVO = fileURLToPath(new URL("volumes.json", import.meta.url));
const antes = existsSync(ARQUIVO) ? JSON.parse(readFileSync(ARQUIVO, "utf8")) : { tickers: {} };
const trocas = JSON.parse(readFileSync(new URL("codigos-antigos.json", import.meta.url), "utf8"));
const tickers = [...new Set([...Object.keys(antes.tickers), ...process.argv.slice(2)])].sort();
if (!tickers.length) throw new Error("Informe os códigos: node scripts/gerar-volumes.mjs BBAS3");

const dias = [];
for (let d = Date.UTC(2016, 11, 1); d < Date.now() - 864e5; d += 864e5) if (new Date(d).getUTCDay() % 6) dias.push(d);
const pregoes = [];
let proximo = 0;
await Promise.all(Array.from({ length: 12 }, async () => {
  while (proximo < dias.length) {
    const d = dias[proximo++];
    const texto = await baixarDia(new Date(d));
    if (!texto) continue;
    const mapa = lerPregao(texto);
    pregoes.push([new Date(d).toISOString().slice(0, 10), tickers.map((t) => {
      const c = mapa.get(t) ?? mapa.get(trocas[t]);
      return c ? Math.round(c.volume / 1000) : null;
    })]);
    if (pregoes.length % 250 === 0) console.log(`${pregoes.length} pregões`);
  }
}));
pregoes.sort(([a], [b]) => (a < b ? -1 : 1));
writeFileSync(ARQUIVO, JSON.stringify({ datas: pregoes.map(([d]) => d), tickers: Object.fromEntries(tickers.map((t, k) => [t, pregoes.map(([, v]) => v[k])])) }));
console.log(`${pregoes.length} pregões, de ${pregoes[0][0]} a ${pregoes.at(-1)[0]}`);
