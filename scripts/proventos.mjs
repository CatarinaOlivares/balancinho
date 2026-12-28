// Reconhece, no fluxo de caixa, as contas de dividendos e juros sobre capital próprio (JCP) pagos.
// O nome é livre em cada empresa. Na dúvida a conta fica de fora: melhor sem dado do que com dado errado.

const PAGOS = /dividend|juros s(obre|\/)?.{0,14}capital pr|\bJ(S)?CP\b|remunera\S* (paga )?a\w* acionista|pagamentos? de proventos/i;
const OUTROS = /não control|minorit|recebid|plano/i; // sócios das controladas ou dinheiro que entrou

export const contaDeProventos = (codigo, descricao) => /^6\.03\.\d\d$/.test(codigo) && PAGOS.test(descricao) && !OUTROS.test(descricao);
