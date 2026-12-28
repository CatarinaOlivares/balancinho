# Plano: comparar, replicar e facilitar a leitura

Continua o [plano da página do ticker](plano-pagina-ticker.md). Situação em 28/12/2026: design da etapa 1 aprovado, na branch `melhorias-leitura`.

**Objetivo:** o investidor médio entender se um número é alto ou baixo, e cada novo banco exigir só curadoria, sem código novo.

## O que as fontes ensinam

As páginas do CFA Institute foram lidas em 28/12/2026. São os resumos públicos; o texto completo das leituras é restrito.

| Fonte | O que diz | O que muda no Balancinho |
|---|---|---|
| [Técnicas de análise financeira](https://www.cfainstitute.org/insights/professional-learning/refresher-readings/2026/financial-analysis-techniques) (nível I) | Compara-se uma empresa com outras no mesmo período e com ela mesma ao longo do tempo. Um índice mostra o que aconteceu, não o porquê | Já há a comparação no tempo; falta a comparação com os pares |
| [Múltiplos de mercado](https://www.cfainstitute.org/insights/professional-learning/refresher-readings/2026/market-based-valuation-price-enterprise-value-multiples) (nível II) | P/L e P/VP se leem contra uma referência: pares, setor ou o próprio passado. A diferença pode ter explicação nos fundamentos. O dividendo é parte do retorno | Mostrar P/L e P/VP ao lado dos pares, com o ROE junto; mostrar o rendimento em proventos |
| [Análise de instituições financeiras](https://www.cfainstitute.org/insights/professional-learning/refresher-readings/2026/analysis-of-financial-institutions) (nível II) | Bancos se analisam pelo CAMELS: capital, qualidade dos ativos, gestão, resultado, liquidez e sensibilidade ao mercado | Há capital (Basileia) e resultado (ROE); falta qualidade dos ativos (inadimplência) |
| [Qualidade dos relatórios](https://www.cfainstitute.org/insights/professional-learning/refresher-readings/2026/evaluating-quality-financial-reports) (nível II) | Lucro distante do caixa da operação tende a durar menos | Fica para empresas não financeiras, depois dos bancos |
| [Padrão V(B), comunicação com clientes](https://www.cfainstitute.org/standards/professionals/code-ethics-standards/standards-of-practice-v-b) | Separar fato de opinião e declarar as limitações | Confirma os selos de fonte; todo número novo traz seu limite na própria página |

## Dados testados

Consulta feita em 28/12/2026. Valores do 3T26; preço de 23/12/2026.

| | ITUB4 | BBAS3 | BBDC4 | SANB11 | Fonte |
|---|---|---|---|---|---|
| ROE em 12 meses | 20,8% | 5,9% | 13,4% | 10,3% | já no site |
| Índice de Basileia | 15,45% | 13,45% | 15,97% | 15,09% | já no site |
| P/L | 9,64 | 7,48 | 5,52 | 7,63 | já no site |
| P/VP | 2,01 | 0,44 | 0,74 | 0,78 | já no site |
| Dividend yield em 12 meses | 2,37% | 3,97% | 11,35% | 8,05% | já no site (B3) |
| Inadimplência ÷ carteira total | 2,35% | 6,40% | 4,26% | 4,11% | já no site (IF.data, relatório 16) |

- **Inadimplência:** o relatório 16 tem o mesmo formato para os quatro bancos, mas só começa em março de 2025. O percentual difere do que cada banco divulga (o Itaú informa 2,0%). A página precisa dizer isso.
- **Dividend yield:** usa a data de corte dos últimos 12 meses. O do Itaú é baixo porque o dividendo extra de R$ 1,87 por ação, de 09/12/2025, acabou de sair da janela.
- **Inflação e CDI:** as séries 433 (IPCA) e 4391 (CDI) do Banco Central responderam. A 433 falhou no endereço `/ultimos/3`; usar `dataInicial` e `dataFinal`.
- **Índice de eficiência fica de fora por enquanto.** No IF.data, o resultado da intermediação do BB no 3T26 é negativo, o que distorceria a conta. Falta uma definição que sirva aos quatro.

## Etapa 1: design (pronta)

| Problema | Solução |
|---|---|
| Tudo tinha o mesmo peso visual | Título maior, dado principal em destaque, explicação mais leve e uma linha entre seções |
| Era preciso rolar para achar o básico | Painel no topo com lucro, preço e valor na bolsa |
| O cartão mostrava o número, mas não o caminho | Minigráfico dos últimos 9 trimestres e variação em etiqueta colorida, com seta |
| No celular, seis cartões altos | Uma lista só, com nome e valor na mesma linha |
| Botões pequenos para o dedo | Períodos em uma peça única, com 44 px de altura |
| "R$ 47,7 bi" se partia no fim da linha | Espaço que não quebra, em todo o site |

O design vale para as 340 empresas. Depois da aprovação, em 28/12/2026, entraram três pedidos: dividend yield, indicadores de preço antes dos gráficos, e gráfico de preço com eixo ajustado ao período e volume. O volume, como o histórico de preço, existe só para os quatro bancos.

## Teste com leitores

Publicar a etapa 1 e fazer o teste já previsto: 3 pessoas, no próprio celular, com 3 perguntas. A etapa 2 só começa se 2 das 3 pessoas acertarem cada pergunta e chegarem à seção de preço. Se não, corrigir primeiro o ponto em que pararam.

## Etapa 2: comparar

1. **Pares.** `scripts/pares.json` define o grupo `bancos-grandes`. Uma seção nova, "Comparação entre bancos", mostra uma medida por vez, em barras, com o banco da página em destaque: ROE, P/L, P/VP, dividend yield e Basileia. A frase diz "o maior dos quatro", nunca "o melhor".
2. **Inflação.** No gráfico de preço, uma frase compara a variação com o IPCA do mesmo período. O CDI só entra com o aviso de que o preço não inclui proventos.

**Pronto quando:** valores conferidos com a tabela acima, seção ausente em quem não tem pares, e fonte fora do ar não derruba a publicação.

## Etapa 3: inadimplência (pronta)

Adiantada em 28/12/2026, por decisão da dona do repositório. `scripts/capital.mjs` lê o relatório 16, e o número entrou no lugar de "Resultado da intermediação", que foi para o balanço completo. O gráfico aparece só em 1 e 2 anos, porque a série começa em 2025.

Na mesma data, as perguntas dos títulos deram lugar a nomes curtos e neutros, como "Dados financeiros".

## Etapa 4: replicar nos bancos

**Já funciona sem código novo** em BBAS3, BBDC4 e SANB11: resumo, números, evolução, preço em 10 anos, Basileia e fatos relevantes. Faltam só notícias e opiniões, que dependem de curadoria.

**Dois comandos para não depender da memória:**

- `npm run nova-ficha -- BBAS3`: cria o rascunho em `site/fontes/`, inclui o banco em `indice.json` e mostra o prompt já preenchido.
- `npm run conferir -- BBAS3`: lista o que está pronto e o que falta (dados, histórico, Basileia, pares, ficha válida, links e revisão).

**Roteiro por banco:**

1. Rodar `nova-ficha` e usar o prompt.
2. Juntar os itens e abrir cada link.
3. Rodar `conferir` e comparar os números com o balanço.
4. Ler a página no celular.
5. Preencher `revisadoEm` e publicar.

| Ordem | Banco | Atenção |
|---|---|---|
| 1 | BBAS3 | ROE e inadimplência destoam dos demais: as notícias precisam explicar o motivo |
| 2 | BBDC4 | Nenhuma pendência conhecida nos dados |
| 3 | SANB11 | É uma unit, e o balanço não detalha os proventos |

**Pronto quando:** os quatro passam em `conferir` e nenhum exige código próprio em `app.js`. Para outro setor, criar o grupo de pares e escolher os 6 números do tipo de empresa.

## O que não fazer

- Nota, ranking geral ou rótulo de "barato" e "caro": seria recomendar.
- Preço-alvo próprio ou projeção.
- Número novo sem tirar outro do destaque: o limite é 6.
- Estimar dado que falta: continua `null`.

## Decisões pendentes

1. Fazer o teste com leitores antes da etapa 2 (recomendado) ou depois.
