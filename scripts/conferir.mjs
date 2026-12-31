// Mostra o que o site atualizou sozinho e o que depende de uma pessoa. Não muda nenhum arquivo.
// Uso: npm run conferir
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { avisoIdade, avisoNoticia } from "../site/fichas.js";
import { periodo } from "../site/formato.js";

const SITE = "https://catarinaolivares.github.io/balancinho/dados/";
const dia = (x) => x.split("-").reverse().join("/");
const diasEntre = (a, b) => Math.floor((Date.parse(b) - Date.parse(a)) / 864e5);
const quantas = (n, uma, varias) => `${n} ${n === 1 ? uma : varias}`;

/** O que pedir para uma ficha; null se estiver em dia. `empresa` é o JSON publicado. */
export function situacaoFicha(ficha, empresa, hoje) {
  const motivos = [];
  if (!ficha.revisadoEm) motivos.push("é rascunho, falta a sua revisão");
  if (empresa.entregue > ficha.consultadoEm) motivos.push(`há balanço novo, entregue em ${dia(empresa.entregue)}`);
  const balanco = { entregue: empresa.entregue, trimestre: empresa.trimestral.datas.at(-1) };
  const opinioes = ficha.itens.filter((x) => x.tipo === "opiniao" && avisoIdade(x, hoje, balanco)).length;
  const noticias = ficha.itens.filter((x) => x.tipo === "fato" && avisoNoticia(x, hoje)).length;
  if (noticias) motivos.push(`${quantas(noticias, "notícia aparece", "notícias aparecem")} como antiga${noticias === 1 ? "" : "s"}`);
  // Opinião velha entre outras novas é normal; o problema é quando a maioria envelheceu.
  if (opinioes > ficha.itens.filter((x) => x.tipo === "opiniao").length / 2) motivos.push(`${quantas(opinioes, "opinião aparece", "opiniões aparecem")} como antiga${opinioes === 1 ? "" : "s"}`);
  return motivos.length ? `${ficha.ticker}: ${motivos.join("; ")}. Última consulta: ${dia(ficha.consultadoEm)}.` : null;
}

/** { automatico, fazer }: duas listas de frases. `ultimoCommit` é a data dele, ou null se não der para saber. */
export function conferir({ geradoEm, empresas, fichas, eventos, guardados, ultimoCommit, hoje }) {
  const automatico = [], fazer = [];
  const preco = empresas.map((e) => e.cotacao?.data).filter(Boolean).sort().at(-1);
  const balanco = empresas.map((e) => e.trimestral.datas.at(-1)).sort().at(-1);
  automatico.push(`Site gerado em ${dia(geradoEm)}.`, preco ? `Preços de ${dia(preco)}.` : "Sem preços: a B3 não respondeu.", `Balanços até o ${periodo(balanco)}.`);
  if (diasEntre(geradoEm, hoje) > 4) fazer.push(`O site não se atualiza há ${diasEntre(geradoEm, hoje)} dias. Veja a aba Actions do GitHub.`);
  if (ultimoCommit && diasEntre(ultimoCommit, hoje) > 45) fazer.push("Faz mais de 45 dias sem mudança no projeto. Com 60, o GitHub pausa a atualização diária: envie qualquer mudança ou reative na aba Actions.");

  for (const ficha of fichas) {
    const e = empresas.find((x) => x.id === ficha.cvm);
    const s = e && situacaoFicha(ficha, e, hoje);
    if (s) fazer.push(`Notícias e opiniões, ${s}`);
  }
  for (const e of empresas) {
    const raiz = e.cotacao?.principal.slice(0, 4);
    if (raiz && eventos[raiz] && !e.cotacao.historico) fazer.push(`${e.cotacao.principal}: sem gráfico de preço. Se houve desdobramento ou bonificação, registre em scripts/desdobramentos.json.`);
  }
  for (const cvm of Object.keys(guardados.basileia)) {
    const ultimo = Object.keys(guardados.basileia[cvm]).sort().at(-1);
    if (diasEntre(ultimo, hoje) > 455) { fazer.push("Números guardados do Banco Central com mais de um ano: rode npm run atualizar e depois node scripts/guardar-banco-central.mjs."); break; }
  }
  return { automatico, fazer };
}

async function principal() {
  const ler = (c) => JSON.parse(readFileSync(new URL(c, import.meta.url), "utf8"));
  const pegar = async (c) => {
    const r = await fetch(`${SITE}${c}?${Date.now()}`);
    if (!r.ok) throw new Error(`O site respondeu HTTP ${r.status} para ${c}`);
    return r.json();
  };
  const indice = ler("../site/fontes/indice.json");
  const { geradoEm } = await pegar("indice.json");
  const empresas = await Promise.all(Object.keys(indice).map((cvm) => pegar(`empresas/${cvm}.json`)));
  let ultimoCommit = null;
  try { ultimoCommit = execSync("git log -1 --format=%cs origin/main", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || null; } catch { /* sem git */ }
  const { automatico, fazer } = conferir({ geradoEm, empresas, fichas: Object.values(indice).map((t) => ler(`../site/fontes/${t}.json`)),
    eventos: ler("desdobramentos.json"), guardados: ler("banco-central.json"), ultimoCommit, hoje: new Date().toISOString().slice(0, 10) });
  console.log(`Atualizado sozinho\n${automatico.map((x) => `  ${x}`).join("\n")}\n`);
  console.log(fazer.length ? `Depende de você\n${fazer.map((x, k) => `  ${k + 1}. ${x}`).join("\n")}\n\nPara as notícias e opiniões, use o texto de prompts/atualizar-ficha.md.` : "Nada depende de você agora.");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await principal();
