// Baixa os dados abertos da CVM e gera os JSON que o site lê, em site/dados/.
// Uso: node scripts/atualizar.mjs
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { lerZip } from "./zip.mjs";
import { avaliar, baixarCotacoes } from "./cotacoes.mjs";
import { baixarFechamentos, historicoDe, juntarCodigos } from "./historico.mjs";
import { baixarBasileia, baixarInadimplencia } from "./capital.mjs";
import { lerFatos } from "./fatos.mjs";
import { contaDeProventos } from "./proventos.mjs";
import { baixarHistorico, baixarProventos, proventosPorAcao, proventosPorMes } from "./dividendos.mjs";
import { volumesDe } from "./volumes.mjs";
import { multiplosPorAno } from "./multiplos.mjs";
import { compararPares } from "./pares.mjs";
import { completarComIndividual, dividir, dozeMeses, fimDoMes, mesesEntre, nomeSetor, receitaSemDescontos, valorAno, valorTrimestre } from "./calculo.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(RAIZ, ".cache");
const SAIDA = join(RAIZ, "site", "dados");
const BASE = "https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC";
const CACHE_HORAS = +(process.env.CACHE_HORAS ?? 24);
const ANO = new Date().getFullYear();
const ANOS = Array.from({ length: 11 }, (_, i) => ANO - 10 + i);
const COLUNAS_TABELA = 6; // as demonstrações completas guardam só os últimos períodos, para o arquivo ficar leve

mkdirSync(CACHE, { recursive: true });

// A CVM renova os arquivos toda semana. Os dos dois últimos anos trazem os balanços novos, então são baixados todo dia.
async function baixar(doc, ano, horas = ano >= ANO - 1 ? Math.min(CACHE_HORAS, 20) : CACHE_HORAS) {
  const nome = `${doc.toLowerCase()}_cia_aberta_${ano}.zip`;
  const local = join(CACHE, nome);
  if (existsSync(local) && Date.now() - statSync(local).mtimeMs < horas * 36e5) return readFileSync(local);
  for (let tentativa = 1; ; tentativa++) {
    try {
      const r = await fetch(`${BASE}/${doc}/DADOS/${nome}`);
      // No começo do ano o arquivo do ano corrente ainda não existe.
      if (r.status === 404 && ano === ANO) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      writeFileSync(local, buf);
      return buf;
    } catch (e) {
      if (tentativa >= 4) throw new Error(`Falha ao baixar ${nome}: ${e.message}`);
      await new Promise((ok) => setTimeout(ok, tentativa * 5000));
    }
  }
}

// `querCnpj` descarta a linha pelo CNPJ (18 primeiros caracteres) antes de interpretá-la.
function* linhas(buf, querCnpj) {
  let ini = 0;
  let cab = null;
  while (ini < buf.length) {
    let fim = buf.indexOf(10, ini);
    if (fim < 0) fim = buf.length;
    if (cab && querCnpj && !querCnpj(buf.toString("latin1", ini, ini + 18))) {
      ini = fim + 1;
      continue;
    }
    const c = buf.toString("latin1", ini, fim).replace(/\r$/, "").split(";");
    ini = fim + 1;
    if (!cab) cab = Object.fromEntries(c.map((n, i) => [n, i]));
    else if (c.length > 1) yield [c, cab];
  }
}

// ---------- 1. Empresas com ações na bolsa ----------
const empresas = new Map(); // CNPJ -> dados cadastrais
const ACAO = /^(Ações|Units|BDR|Certificados de Dep)/i;
const TICKER = /^[A-Z][A-Z0-9]{3}\d{1,2}$/;
for (const ano of ANOS) {
  const buf = await baixar("FCA", ano);
  if (!buf) continue;
  const arq = lerZip(buf, (n) => /_(geral|valor_mobiliario)_/.test(n));
  const pega = (t) => arq[Object.keys(arq).find((n) => n.includes(t))];
  const doAno = new Map();
  for (const [c, h] of linhas(pega("_geral_"))) {
    const versao = +c[h.Versao];
    const cnpj = c[h.CNPJ_Companhia];
    if ((doAno.get(cnpj)?.versao ?? -1) > versao) continue;
    doAno.set(cnpj, {
      versao, cnpj, ano,
      nome: c[h.Nome_Empresarial].trim(),
      cvm: String(+c[h.Codigo_CVM]),
      setor: nomeSetor(c[h.Setor_Atividade]),
      ativo: c[h.Situacao_Registro_CVM] === "Ativo",
      naBolsa: false,
      tickers: new Set(),
    });
  }
  for (const [c, h] of linhas(pega("_valor_mobiliario_"))) {
    const e = doAno.get(c[h.CNPJ_Companhia]);
    if (!e || +c[h.Versao] !== e.versao || c[h.Mercado] !== "Bolsa") continue;
    if (!ACAO.test(c[h.Valor_Mobiliario]) || c[h.Data_Fim_Negociacao]) continue;
    e.naBolsa = true;
    for (const t of c[h.Codigo_Negociacao].toUpperCase().split(/[^A-Z0-9]+/)) if (TICKER.test(t)) e.tickers.add(t);
  }
  for (const [cnpj, e] of doAno) {
    // Algumas empresas deixam o código em branco em um ano; aproveita o do ano anterior.
    if (!e.tickers.size) e.tickers = empresas.get(cnpj)?.tickers ?? e.tickers;
    empresas.set(cnpj, e);
  }
}
// Empresas que preencheram o código errado (ou nenhum) no cadastro da CVM. A correção vale mesmo que o cadastro traga um código.
const correcoes = JSON.parse(readFileSync(join(RAIZ, "scripts", "tickers-corrigidos.json"), "utf8"));
for (const e of empresas.values()) if (correcoes[e.cvm]) e.tickers = new Set(correcoes[e.cvm].tickers);
for (const [cnpj, e] of empresas) if (!e.ativo || !e.naBolsa || e.ano < ANO - 1) empresas.delete(cnpj);
console.log(`${empresas.size} empresas com ações na bolsa`);

// ---------- 2. Demonstrações ----------
// base.get(cnpj)[con|ind] = { saldo: Map(conta -> Map(fim -> v)), fluxo: Map(conta -> Map("ini|fim" -> v)) }
const base = new Map();
const docs = new Map(); // cnpj -> Map(fim -> {link, recebido, versao})
const capital = new Map(); // cnpj -> Map(data -> { on, pn })
const lucroPorAcao = new Map(); // cnpj -> Map(data -> R$ por ação no trimestre)
const nivel3 = /^\d(\.\d\d){0,2}$/;
const contaDva = /^Depreciação, Amortização e Exaustão$/i;
const chaveConta = (cod, desc) =>
  cod + "|" + desc.normalize("NFD").toLowerCase().replace(/[^a-z0-9]|\b(da|de|do|dos|das|a|ao|aos|em|e|ou)\b/g, "");
const nomes = new Map(); // chave -> descrição mais recente

for (const ano of ANOS) {
  for (const doc of ["ITR", "DFP"]) {
    const buf = await baixar(doc, ano);
    if (!buf) continue;
    const arq = lerZip(buf, (n) => /_(BPA|BPP|DRE|DFC_MI|DFC_MD|DVA)_(con|ind)_/.test(n) || /_cia_aberta_(composicao_capital_)?\d{4}\.csv$/.test(n));
    const versoes = new Map();
    for (const [n, b] of Object.entries(arq)) {
      if (!/_cia_aberta_\d{4}\.csv$/.test(n)) continue;
      for (const [c, h] of linhas(b)) {
        const cnpj = c[h.CNPJ_CIA];
        if (!empresas.has(cnpj)) continue;
        const k = `${cnpj}|${c[h.DT_REFER]}`;
        const v = +c[h.VERSAO];
        if ((versoes.get(k) ?? 0) > v) continue;
        versoes.set(k, v);
        if (!docs.has(cnpj)) docs.set(cnpj, new Map());
        docs.get(cnpj).set(c[h.DT_REFER], { link: c[h.LINK_DOC].replace(/^http:/, "https:"), recebido: c[h.DT_RECEB], versao: v });
      }
    }
    for (const [n, b] of Object.entries(arq)) {
      if (!n.includes("composicao_capital")) continue;
      for (const [c, h] of linhas(b, (x) => empresas.has(x))) {
        const cnpj = c[h.CNPJ_CIA];
        if (versoes.get(`${cnpj}|${c[h.DT_REFER]}`) !== +c[h.VERSAO]) continue;
        if (!capital.has(cnpj)) capital.set(cnpj, new Map());
        capital.get(cnpj).set(c[h.DT_REFER], {
          on: +c[h.QT_ACAO_ORDIN_CAP_INTEGR] - +c[h.QT_ACAO_ORDIN_TESOURO],
          pn: +c[h.QT_ACAO_PREF_CAP_INTEGR] - +c[h.QT_ACAO_PREF_TESOURO],
        });
      }
    }
    for (const [n, b] of Object.entries(arq)) {
      const m = n.match(/_(BPA|BPP|DRE|DFC_MI|DFC_MD|DVA)_(con|ind)_/);
      if (!m) continue;
      const [, tab, visao] = m;
      for (const [c, h] of linhas(b, (x) => empresas.has(x))) {
        const cnpj = c[h.CNPJ_CIA];
        if (!empresas.has(cnpj) || c[h.ORDEM_EXERC] !== "ÚLTIMO") continue;
        if (versoes.get(`${cnpj}|${c[h.DT_REFER]}`) !== +c[h.VERSAO]) continue;
        const cod = c[h.CD_CONTA];
        const desc = c[h.DS_CONTA].trim();
        if (tab === "DRE" && /^3\.99\.01\.\d\d$/.test(cod) && +c[h.VL_CONTA] && mesesEntre(c[h.DT_INI_EXERC], c[h.DT_FIM_EXERC]) === 3) {
          if (!lucroPorAcao.has(cnpj)) lucroPorAcao.set(cnpj, new Map());
          if (!lucroPorAcao.get(cnpj).has(c[h.DT_FIM_EXERC])) lucroPorAcao.get(cnpj).set(c[h.DT_FIM_EXERC], +c[h.VL_CONTA]);
        }
        let chave;
        if (tab === "DVA") {
          if (!contaDva.test(desc)) continue;
          chave = "DA";
        } else if (tab.startsWith("DFC")) {
          if (/^6\.0[123]$/.test(cod)) chave = cod;
          else if (contaDeProventos(cod, desc)) chave = "PROVENTOS";
          else if (/^6\.01\.\d\d\.\d\d$/.test(cod) && /^Deprecia/i.test(desc)) chave = "DA_CAIXA";
          else continue;
        } else {
          if (!nivel3.test(cod) || cod.startsWith("3.99")) continue;
          chave = chaveConta(cod, desc);
          nomes.set(chave, desc);
        }
        const valor = +c[h.VL_CONTA] / (c[h.ESCALA_MOEDA] === "MIL" ? 1 : 1000);
        if (!base.has(cnpj)) base.set(cnpj, {});
        const v = (base.get(cnpj)[visao] ??= { saldo: new Map(), fluxo: new Map() });
        const saldo = tab === "BPA" || tab === "BPP";
        const mapa = saldo ? v.saldo : v.fluxo;
        if (!mapa.has(chave)) mapa.set(chave, new Map());
        const quando = saldo ? c[h.DT_FIM_EXERC] : `${c[h.DT_INI_EXERC]}|${c[h.DT_FIM_EXERC]}`;
        const alvo = mapa.get(chave);
        alvo.set(quando, chave.startsWith("DA") || chave === "PROVENTOS" ? (alvo.get(quando) ?? 0) + valor : valor);
      }
    }
    console.log(`${doc} ${ano} ok`);
  }
}

// ---------- 3. Indicadores ----------
const cod = (k) => k.split("|")[0];
const arred = (v) => (v == null ? null : Math.round(v));
const razao = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 1e4) / 1e4);

function montar(e, v, anual) {
  const ativo = [...v.saldo].find(([k]) => cod(k) === "1")?.[1] ?? new Map();
  let datas = [...ativo].filter(([, x]) => x > 0).map(([d]) => d).sort();
  const dre = [...v.fluxo].filter(([k]) => k.startsWith("3."));
  if (anual) datas = datas.filter((d) => dre.some(([, p]) => valorAno(p, d) != null));
  if (!datas.length) return null;

  const fluxoEm = anual ? valorAno : valorTrimestre;
  const bruto = new Map();
  for (const [k, p] of v.saldo) bruto.set(k, datas.map((d) => p.get(d) ?? null));
  for (const [k, p] of v.fluxo) bruto.set(k, datas.map((d) => fluxoEm(p, d)));

  // Junta, período a período, as contas que atendem ao teste. O código de uma conta pode mudar
  // de um ano para outro, ou do trimestral para o anual, então isso vem antes de qualquer subtração.
  const juntar = (teste) => {
    const r = new Map();
    for (const mapa of [v.saldo, v.fluxo])
      for (const [k, p] of mapa) if (teste(cod(k), nomes.get(k) ?? "")) for (const [q, x] of p) if (!r.get(q)) r.set(q, x);
    return r;
  };
  const emSerie = (p) => datas.map((d) => (p.has(d) ? p.get(d) : fluxoEm(p, d)));
  const serie = (teste) => emSerie(juntar(teste));
  const porCodigo = (c) => serie((x) => x === c);
  const soma = (...ss) => datas.map((_, i) => {
    const vs = ss.map((s) => s[i]).filter((x) => x != null);
    return vs.length ? vs.reduce((a, b) => a + b, 0) : null;
  });

  const conta301 = [...bruto].filter(([k, s]) => cod(k) === "3.01" && s.some((x) => x != null)).map(([k]) => nomes.get(k)).at(-1) ?? "";
  const tipo = /intermedia/i.test(conta301) ? "banco" : /segurador/i.test(conta301) ? "seguradora" : "geral";
  const n2 = (c) => /^\d\.\d\d$/.test(c);
  const lucroPeriodos = juntar((c, d) => n2(c) && c[0] === "3" && /^(Lucro|Resultado).*(do|no) Período$/i.test(d));
  const controladora = juntar((c, d) => c[0] === "3" && /^Atribuído a(os)? Sócios da Empresa Controladora/i.test(d));
  for (const [q, x] of controladora) if (x) lucroPeriodos.set(q, x);
  const lucro = emSerie(lucroPeriodos);
  const pl = serie((c, d) => n2(c) && c[0] === "2" && /^Patrimônio Líquido/i.test(d));
  const minoritarios = serie((c, d) => c[0] === "2" && /Não Controladores/i.test(d));
  const plControl = pl.map((x, i) => (x == null ? null : x - (minoritarios[i] ?? 0)));
  // Holdings informam receita zero: o resultado vem das participações, então não há receita a mostrar.
  const receitaPeriodos = juntar((c) => c === "3.01");
  const filhas = [...v.fluxo].filter(([k]) => /^3\.01\.\d\d$/.test(cod(k))).map(([k, p]) => [nomes.get(k), p]);
  // Em bancos, a despesa de juros faz parte da intermediação e fica.
  const receita = emSerie(tipo === "banco" ? receitaPeriodos : receitaSemDescontos(receitaPeriodos, filhas)).map((x) => x || null);
  const brutoRes = porCodigo("3.03");

  const s = { receita, resultadoBruto: brutoRes, lucro, ativo: porCodigo("1"), pl, plControl,
    fco: bruto.get("6.01") ?? datas.map(() => null), fci: bruto.get("6.02") ?? datas.map(() => null), fcf: bruto.get("6.03") ?? datas.map(() => null) };
  if (tipo === "geral") {
    s.ebit = porCodigo("3.05");
    // Emissores estrangeiros não preenchem a DVA; aí vale a depreciação do fluxo de caixa.
    // Sem nenhuma das duas, o EBITDA fica em branco em vez de sair igual ao EBIT.
    const da = datas.map((_, i) => bruto.get("DA")?.[i] || bruto.get("DA_CAIXA")?.[i] || null);
    s.ebitda = s.ebit.map((x, i) => (x == null || da[i] == null ? null : x + Math.abs(da[i])));
    s.financeiro = porCodigo("3.06");
    s.caixa = soma(porCodigo("1.01.01"), porCodigo("1.01.02"));
    s.divida = soma(porCodigo("2.01.04"), porCodigo("2.02.01"));
    s.dividaLiquida = s.divida.map((x, i) => (x == null || s.caixa[i] == null ? null : x - s.caixa[i]));
    s.ativoCirculante = porCodigo("1.01");
    s.passivoCirculante = porCodigo("2.01");
  }
  // No fluxo de caixa, pagamento é negativo. Sinal trocado é erro de preenchimento: fica sem dado.
  s.proventos = (bruto.get("PROVENTOS") ?? datas.map(() => null)).map((x) => (x == null || x > 0 ? null : Math.abs(x)));
  if (tipo === "banco") {
    // Gasto com clientes que não pagam. O código e o nome da conta mudam entre bancos e documentos.
    s.perdasCredito = serie((c, d) => c[0] === "3" && /Perda.*Esperada.*(Operações de Crédito|Risco de Crédito)/i.test(d)).map((x) => (x ? -x : null));
  }
  // Valores de 12 meses: no anual é o próprio ano.
  const doze = (x) => (anual ? x : datas.map((_, i) => dozeMeses(datas, x, i)));
  const r = {};
  const div = (a, b) => datas.map((_, i) => razao(dividir(a[i], b[i])));
  s.receita12 = doze(receita);
  s.lucro12 = doze(lucro);
  r.margemLiquida = div(lucro, receita);
  r.roe = div(s.lucro12, plControl);
  if (tipo === "geral") {
    s.ebitda12 = doze(s.ebitda);
    r.margemBruta = div(brutoRes, receita);
    r.margemEbitda = div(s.ebitda, receita);
    r.dividaEbitda = div(s.dividaLiquida, s.ebitda12);
    r.liquidez = div(s.ativoCirculante, s.passivoCirculante);
  }
  for (const k in s) s[k] = s[k].map(arred);

  const demonstracao = (p) => [...bruto].map(([k, x]) => [k, x.slice(-COLUNAS_TABELA)])
    .filter(([k, x]) => k.includes("|") && k.startsWith(p) && x.some((y) => y))
    .sort(([a], [b]) => (cod(a) < cod(b) ? -1 : cod(a) > cod(b) ? 1 : 0))
    .map(([k, x]) => ({ c: cod(k), d: nomes.get(k), v: x.map(arred) }));
  return { tipo, datas, valores: s, razoes: r, linhas: { dre: demonstracao("3"), ativo: demonstracao("1"), passivo: demonstracao("2") } };
}

let cotacoes = new Map();
try {
  cotacoes = await baixarCotacoes();
  console.log(`${cotacoes.size} cotações da B3`);
} catch (e) {
  // Sem a B3 o site continua útil: publica os balanços sem preço.
  console.warn(`::warning::Cotações indisponíveis: ${e.message}`);
}

const eventos = JSON.parse(readFileSync(join(RAIZ, "scripts", "desdobramentos.json"), "utf8"));
const volumes = JSON.parse(readFileSync(join(RAIZ, "scripts", "volumes.json"), "utf8"));
let fechamentos = [];
try {
  const trocas = JSON.parse(readFileSync(join(RAIZ, "scripts", "codigos-antigos.json"), "utf8"));
  if (cotacoes.size) fechamentos = juntarCodigos(await baixarFechamentos(join(CACHE, "fechamentos.json"), volumes), trocas);
} catch (e) {
  console.warn(`::warning::Histórico de preços indisponível: ${e.message}`);
}

let proventos = new Map(), historicoProventos = new Map();
const negociados = new Set([...cotacoes.values()].map((c) => c.isin));
try {
  if (cotacoes.size) proventos = await baixarProventos([...empresas].filter(([cnpj]) => base.has(cnpj)).flatMap(([, e]) => [...e.tickers].map((t) => t.slice(0, 4))));
  console.log(`Proventos por ação de ${proventos.size} empresas`);
  // Só para quem tem os desdobramentos conferidos: sem eles, não dá para comparar um ano com o outro.
  historicoProventos = await baixarHistorico(Object.keys(eventos).filter((r) => proventos.get(r)?.pregao).map((r) => [r, proventos.get(r).pregao]));
} catch (e) {
  console.warn(`::warning::Proventos por ação indisponíveis: ${e.message}`);
}

const conglomerados = JSON.parse(readFileSync(join(RAIZ, "scripts", "conglomerados.json"), "utf8"));
const guardados = JSON.parse(readFileSync(join(RAIZ, "scripts", "banco-central.json"), "utf8"));
const doBancoCentral = {};
await Promise.all([["basileia", (o) => baixarBasileia(conglomerados, ANOS[0], o)], ["inadimplencia", (o) => baixarInadimplencia(conglomerados, o)]].map(async ([nome, baixarSerie]) => {
  const { serie, falhas } = await baixarSerie({ salvos: guardados[nome] });
  doBancoCentral[nome] = serie;
  if (falhas.length) console.warn(`::warning::Banco Central, ${nome}: ${falhas.join("; ")}. Valem os números guardados, se houver.`);
  else console.log(`Banco Central: ${nome} ok`);
}));

let fatos = new Map();
try {
  // Os fatos mudam todo dia, então não usam o cache semanal dos balanços.
  const zips = (await Promise.all([ANO - 1, ANO].map((a) => baixar("IPE", a, Math.min(CACHE_HORAS, 6))))).filter(Boolean);
  const umAno = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  fatos = lerFatos(zips.flatMap((z) => Object.values(lerZip(z))).flatMap((b) => [...linhas(b, (x) => empresas.has(x))]), umAno);
  console.log(`Fatos relevantes de ${fatos.size} empresas`);
} catch (e) {
  console.warn(`::warning::Fatos relevantes indisponíveis: ${e.message}`);
}

rmSync(SAIDA, { recursive: true, force: true });
mkdirSync(join(SAIDA, "empresas"), { recursive: true });
const indice = [];
const grupos = Object.values(JSON.parse(readFileSync(join(RAIZ, "scripts", "pares.json"), "utf8")));
const comPares = new Set(grupos.flatMap((g) => g.empresas.map(([cvm]) => cvm)));
const geradas = new Map(); // só as empresas de algum grupo: a comparação precisa de todas prontas
const gravar = (cvm, dados) => writeFileSync(join(SAIDA, "empresas", `${cvm}.json`), JSON.stringify(dados));
const limite = fimDoMes(new Date().toISOString().slice(0, 10), -13);
for (const [cnpj, e] of empresas) {
  const b = base.get(cnpj);
  if (!b) continue;
  if (b.con && b.ind) completarComIndividual(b.con, b.ind);
  const con = b.con && montar(e, b.con, false);
  const ind = b.ind && montar(e, b.ind, false);
  // Prefere o consolidado (empresa + controladas); usa o individual se não houver ou estiver defasado.
  const usaCon = con && (!ind || con.datas.at(-1) >= ind.datas.at(-1));
  const tri = usaCon ? con : ind;
  if (!tri || tri.datas.at(-1) < limite) continue;
  const anual = montar(e, usaCon ? b.con : b.ind, true);
  for (const [nome, serie] of Object.entries(doBancoCentral)) if (serie.has(e.cvm)) for (const p of [tri, anual]) if (p) p.razoes[nome] = p.datas.map((d) => serie.get(e.cvm)[d] ?? null);
  const ult = tri.datas.length - 1;
  const doc = docs.get(cnpj)?.get(tri.datas[ult]);
  const fim = tri.datas[ult];
  const cotacao = avaliar({
    tickers: [...e.tickers].sort(), cotacoes, acoes: capital.get(cnpj)?.get(fim), lucroMil: tri.valores.lucro[ult],
    lucroPorAcao: lucroPorAcao.get(cnpj)?.get(fim), lucro12: tri.valores.lucro12[ult], patrimonioMil: tri.valores.plControl[ult],
  });
  if (cotacao) {
    const raiz = cotacao.principal.slice(0, 4);
    cotacao.historico = historicoDe(cotacao.principal, fechamentos, eventos[raiz], cotacoes.get(cotacao.principal));
    cotacao.volumes = cotacao.historico && volumesDe(cotacao.principal, volumes, fechamentos);
    cotacao.multiplos = cotacao.historico && multiplosPorAno({ ticker: cotacao.principal, anual, acoes: capital.get(cnpj), fechamentos, eventos: eventos[raiz] });
    const bdr = /3[1-9]$/.test(cotacao.principal);
    const hoje = new Date().toISOString().slice(0, 10);
    const porAcao = bdr ? null : proventosPorAcao(proventos.get(raiz), cotacoes.get(cotacao.principal).isin, negociados, hoje);
    const meses = proventosPorMes(historicoProventos.get(raiz), cotacao.principal, eventos[raiz], porAcao, hoje);
    if (historicoProventos.has(raiz) && porAcao != null && !meses) console.warn(`::warning::${cotacao.principal}: proventos por mês não batem com o dividend yield`);
    cotacao.dividendos = porAcao == null ? null : { porAcao, rendimento: Math.round((porAcao / cotacao.preco) * 1e4) / 1e4, ...(meses && { ate: hoje, meses }) };
    cotacao.notas = (eventos[raiz] ?? []).filter((x) => x.nota).map((x) => ({ data: x.ex, texto: x.nota }));
    if (fechamentos.length && eventos[raiz] && !cotacao.historico) console.warn(`::warning::${cotacao.principal} sem histórico: confira desdobramentos.json`);
  }
  const tickers = [...new Set([...e.tickers, ...(cotacao?.precos.map((p) => p.t) ?? [])])].sort();
  const cad = { id: e.cvm, nome: e.nome, cnpj, setor: e.setor, tickers, tipo: tri.tipo };
  const dados = { ...cad, consolidado: !!usaCon, documento: doc?.link ?? null, entregue: doc?.recebido ?? null, fatos: fatos.get(cnpj) ?? [], cotacao, trimestral: tri, anual };
  gravar(e.cvm, dados);
  if (comPares.has(e.cvm)) geradas.set(e.cvm, dados);
  const u = (g, k) => tri[g][k]?.[ult] ?? null;
  const anoAntes = tri.datas.indexOf(fimDoMes(tri.datas[ult], -12));
  const antes = (k) => (anoAntes < 0 ? null : tri.valores[k]?.[anoAntes] ?? null);
  const cresc = (k) => razao(antes(k) > 0 && u("valores", k) != null ? u("valores", k) / antes(k) - 1 : null);
  indice.push({ ...cad, preco: cotacao?.preco ?? null, valorMercado: cotacao?.valorMercado ?? null,
    precoLucro: cotacao?.precoLucro ?? null, precoVp: cotacao?.precoVp ?? null, data: tri.datas[ult], entregue: doc?.recebido ?? null,
    receita12: u("valores", "receita12"), lucro12: u("valores", "lucro12"), crescReceita: cresc("receita"),
    margemLiquida: razao(dividir(u("valores", "lucro12"), u("valores", "receita12"))),
    roe: u("razoes", "roe"), dividaEbitda: u("razoes", "dividaEbitda") });
}
for (const g of grupos) {
  const pares = compararPares(g, geradas);
  if (pares?.empresas.length !== g.empresas.length) console.warn(`::warning::${g.titulo}: só ${pares?.empresas.length ?? 0} de ${g.empresas.length} empresas`);
  for (const { id } of pares?.empresas ?? []) gravar(id, { ...geradas.get(id), pares });
}
if (indice.length < 200) throw new Error(`Só ${indice.length} empresas geradas; algo mudou nos arquivos da CVM. Nada será publicado.`);
indice.sort((a, b) => (b.receita12 ?? 0) - (a.receita12 ?? 0));
writeFileSync(join(SAIDA, "indice.json"), JSON.stringify({ geradoEm: new Date().toISOString().slice(0, 10), empresas: indice }));
console.log(`${indice.length} empresas geradas`);
