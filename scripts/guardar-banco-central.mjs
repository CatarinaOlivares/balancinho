// Guarda em banco-central.json os números do Banco Central que estão em site/dados/, sem apagar os já guardados.
// Uso: node scripts/guardar-banco-central.mjs, depois de `npm run atualizar`. Convém rodar uma vez por ano.
import { readFileSync, writeFileSync } from "node:fs";

const ler = (caminho) => JSON.parse(readFileSync(new URL(caminho, import.meta.url), "utf8"));
const destino = new URL("banco-central.json", import.meta.url);
let antes = {};
try { antes = ler("banco-central.json"); } catch { /* primeira vez */ }

const saida = {};
for (const nome of ["basileia", "inadimplencia"]) {
  saida[nome] = {};
  for (const cvm of Object.keys(ler("conglomerados.json"))) {
    const e = ler(`../site/dados/empresas/${cvm}.json`);
    const valores = { ...antes[nome]?.[cvm] };
    for (const p of [e.trimestral, e.anual]) p?.datas.forEach((d, i) => { if (p.razoes[nome]?.[i] != null) valores[d] = p.razoes[nome][i]; });
    if (Object.keys(valores).length) saida[nome][cvm] = Object.fromEntries(Object.entries(valores).sort(([a], [b]) => (a < b ? -1 : 1)));
    console.log(`${nome} ${cvm}: ${Object.keys(valores).length} trimestres`);
  }
}
writeFileSync(destino, `${JSON.stringify(saida, null, 1)}\n`);
