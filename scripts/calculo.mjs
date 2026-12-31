// Regras de cálculo, separadas da leitura dos arquivos para poderem ser testadas.

const doisDig = (n) => String(n).padStart(2, "0");

/** Último dia do mês que fica `n` meses depois de `data` (AAAA-MM-DD). */
export function fimDoMes(data, n) {
  const [a, m] = data.split("-").map(Number);
  const d = new Date(Date.UTC(a, m + n, 0));
  return `${d.getUTCFullYear()}-${doisDig(d.getUTCMonth() + 1)}-${doisDig(d.getUTCDate())}`;
}

export function mesesEntre(ini, fim) {
  const [a1, m1] = ini.split("-").map(Number);
  const [a2, m2] = fim.split("-").map(Number);
  return (a2 - a1) * 12 + (m2 - m1) + 1;
}

/**
 * Valor de 3 meses terminado em `fim`.
 * `periodos` é um Map "ini|fim" -> valor. Quando a empresa só informa o acumulado
 * (fluxo de caixa, e sempre no 4º trimestre), subtrai o acumulado do trimestre anterior.
 */
export function valorTrimestre(periodos, fim) {
  if (!periodos) return null;
  let acumulado = null;
  for (const [chave, valor] of periodos) {
    const [ini, f] = chave.split("|");
    if (f !== fim) continue;
    const meses = mesesEntre(ini, f);
    if (meses === 3) return valor;
    if (meses > 3 && meses <= 12) acumulado = { ini, valor };
  }
  if (!acumulado) return null;
  const anterior = periodos.get(`${acumulado.ini}|${fimDoMes(fim, -3)}`);
  return anterior == null ? null : acumulado.valor - anterior;
}

export function valorAno(periodos, fim) {
  if (!periodos) return null;
  for (const [chave, valor] of periodos) {
    const [ini, f] = chave.split("|");
    if (f === fim && mesesEntre(ini, f) === 12) return valor;
  }
  return null;
}

/** Soma dos 4 trimestres terminados na posição i; null se faltar algum ou houver buraco. */
export function dozeMeses(datas, serie, i) {
  if (i < 3) return null;
  let soma = 0;
  for (let k = 0; k < 4; k++) {
    if (datas[i - k] !== fimDoMes(datas[i], -3 * k) || serie[i - k] == null) return null;
    soma += serie[i - k];
  }
  return soma;
}

export function dividir(a, b) {
  return a == null || b == null || b <= 0 ? null : a / b;
}

/**
 * Receita sem os períodos em que a empresa a entregou já descontada de despesas ou custos (contas negativas dentro de 3.01).
 * Nesses períodos o número não é a receita, então fica sem dado. `filhas`: lista de [nome da conta, Map período -> valor].
 */
export function receitaSemDescontos(receita, filhas) {
  const limpa = new Map(receita);
  for (const [nome, periodos] of filhas) if (/^(Despesas?|Custos?)\b/i.test(nome)) for (const [q, v] of periodos) if (v < 0) limpa.delete(q);
  return limpa;
}

const SETORES = { "Máqs., Equip., Veíc. e Peças": "Máquinas, Equipamentos, Veículos e Peças", "Const. Civil, Mat. Const. e Decoração": "Construção Civil, Mat. Constr. e Decoração" };

/** Setor do cadastro da CVM. Holdings vêm com um prefixo e, às vezes, com o setor abreviado de outro jeito. */
export function nomeSetor(texto) {
  const setor = texto.replace(/^Emp\. Adm\. Part\. - /, "").trim() || "Outros";
  return SETORES[setor] ?? setor;
}

/**
 * Empresa sem controladas publica só o balanço individual, que nesse caso equivale ao consolidado.
 * Completa os anos em que o consolidado não existe; nunca mistura os dois no mesmo ano.
 */
export function completarComIndividual(con, ind) {
  for (const tipo of ["saldo", "fluxo"]) {
    const anos = new Set();
    for (const p of con[tipo].values()) for (const [q, v] of p) if (v) anos.add(q.slice(0, 4));
    for (const [conta, p] of ind[tipo]) {
      for (const [q, v] of p) {
        if (anos.has(q.slice(0, 4))) continue;
        if (!con[tipo].has(conta)) con[tipo].set(conta, new Map());
        con[tipo].get(conta).set(q, v);
      }
    }
  }
}
