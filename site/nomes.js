// Nome conhecido das empresas e busca. A CVM registra muitos bancos como "BCO", que ninguém digita.
// Funções puras.

/** Código CVM -> [nome conhecido, outros termos de busca]. Quem não está aqui fica com o nome da CVM. */
const CONHECIDOS = {
  19348: ["Itaú Unibanco"],
  1023: ["Banco do Brasil", "BB"],
  906: ["Bradesco"],
  20532: ["Santander Brasil"],
  22616: ["BTG Pactual"],
  1210: ["Banrisul"],
  80217: ["Banco Inter"],
  1228: ["Banco do Nordeste", "BNB"],
  1325: ["Banco Mercantil"],
  1309: ["Banco Mercantil de Investimentos"],
  24600: ["Banco BMG"],
  20958: ["Banco ABC Brasil"],
  922: ["Banco da Amazônia", "Basa"],
  20567: ["Banco Pine"],
  1155: ["Banestes"],
  1171: ["Banpará"],
  1120: ["Banese"],
};

export const semAcento = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const palavras = (s) => semAcento(s).split(/[^a-z0-9]+/).filter(Boolean);

/** Troca `nome` pelo conhecido e guarda o da CVM em `razaoSocial`. */
export function identificar(e) {
  const [nome] = CONHECIDOS[e.id] ?? [];
  return nome ? { ...e, nome, razaoSocial: e.nome } : e;
}

/** Tudo que pode ser digitado para achar a empresa. */
export function termosDeBusca(e) {
  return [...new Set(palavras([...e.tickers, e.nome, e.razaoSocial, CONHECIDOS[e.id]?.[1], e.setor === "Bancos" ? "banco bancos" : null].filter(Boolean).join(" ")))];
}

/** Empresas que têm todas as palavras digitadas: primeiro as iguais, depois as que começam assim, depois as que contêm. Empate mantém a ordem recebida. */
export function buscar(empresas, texto, limite = 8) {
  const digitadas = palavras(texto).filter((p, _, todas) => todas.length === 1 || !/^(d[aeo]s?|e)$/.test(p));
  if (!digitadas.length) return [];
  const nota = (termos) => Math.max(...digitadas.map((p) => (termos.includes(p) ? 0 : termos.some((t) => t.startsWith(p)) ? 1 : termos.some((t) => t.includes(p)) ? 2 : Infinity)));
  return empresas.map((e) => [nota(e.termos ?? termosDeBusca(e)), e]).filter(([n]) => n < Infinity).sort(([a], [b]) => a - b).slice(0, limite).map(([, e]) => e);
}
