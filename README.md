# Balancinho

Balanços das empresas da bolsa brasileira, fáceis de ler. Os balanços vêm da [CVM](https://dados.cvm.gov.br/) e as cotações, da [B3](https://www.b3.com.br/).

**Site:** https://catarinaolivares.github.io/balancinho/

O Balancinho explica números e não recomenda compra nem venda. As opiniões de analistas são de terceiros, com autor, data e link.

## O que o site mostra

| Empresas | O que aparece |
|---|---|
| Todas, cerca de 340 | Resumo do trimestre, dados financeiros, evolução, fatos relevantes e balanço completo. Quando há dados da B3, também preço, P/L, P/VP e dividend yield |
| 4 bancos e 12 elétricas | Também preço em até 10 anos, volume, P/L e P/VP por ano e comparação com empresas parecidas |
| As que têm ficha em `site/fontes/` | Também notícias e opiniões revisadas à mão e, em algumas, a origem dos dividendos |

## Como funciona

1. `scripts/atualizar.mjs` baixa os balanços trimestrais (ITR) e anuais (DFP) dos últimos anos e gera arquivos JSON em `site/dados/`.
2. O site em `site/` é estático e lê esses arquivos.
3. `scripts/cotacoes.mjs` busca o último fechamento de cada ação e calcula valor de mercado, P/L e P/VP.
4. O GitHub Actions publica no GitHub Pages depois de cada pregão. A CVM renova os balanços uma vez por semana, em geral aos domingos.

Os verbetes do glossário ficam em `site/termos.js`.

## Rodar no computador

Precisa só do Node 22 ou mais novo.

```
npm run atualizar
npm run teste
npm run servir
```

Depois abra http://localhost:4173.

## Manter atualizado

| O quê | Quando | Quem faz |
|---|---|---|
| Preço, dividendos, P/L e P/VP | De terça a sábado, depois de cada pregão | O site, sozinho |
| Balanços e fatos relevantes | Na primeira atualização depois que a CVM renova os arquivos | O site, sozinho |
| Basileia e inadimplência | Quando o Banco Central publica o trimestre | O site, sozinho |
| Notícias e opiniões | A cada balanço, ou quando o `npm run conferir` apontar itens antigos | Você, com `prompts/atualizar-ficha.md` |
| Origem dos dividendos | Junto com as notícias e opiniões | Você, no campo `dividendos` da ficha |
| Desdobramentos e bonificações | Quando acontecem | Você, em `scripts/desdobramentos.json` |

Para saber o que depende de você, rode `npm run conferir`. Para atualizar na hora, abra *Actions → Atualizar dados e publicar → Run workflow* no GitHub.

## Publicar

Em *Settings → Pages* do repositório, escolha **GitHub Actions** em *Source*. A partir daí, cada push na `main` publica o site.

O GitHub pausa agendamentos em repositórios públicos após 60 dias sem commits. Se isso acontecer, reative na aba *Actions*.

## Incluir uma empresa

Toda empresa listada já aparece com o balanço. Para ela ter também histórico, comparação e notícias:

1. **Eventos.** Registre desdobramentos e bonificações dos últimos 10 anos em `scripts/desdobramentos.json`. Se não houver nenhum, deixe a lista vazia: sem a empresa no arquivo, o histórico não aparece.
2. **Código antigo.** Se a ação mudou de código nesse período, ligue o novo ao antigo em `scripts/codigos-antigos.json`.
3. **Volume.** Rode `node scripts/gerar-volumes.mjs CÓDIGO`. Leva alguns minutos.
4. **Comparação.** Inclua a empresa em um grupo de `scripts/pares.json`, só com empresas de atividade parecida.
5. **Conferência.** Rode `npm run atualizar`, `npm run teste` e `npm run servir`, e veja a página.
6. **Ficha.** Crie `site/fontes/CÓDIGO.json` no formato das que já existem e registre em `site/fontes/indice.json`. Enquanto `revisadoEm` for `null`, ela só aparece no seu computador.

As seções abaixo detalham cada arquivo.

## Índice de Basileia

Vem do IF.data, do Banco Central. Para incluir um banco, registre em `scripts/conglomerados.json` o código CVM e o código do conglomerado prudencial (`CodConglomeradoPrudencial`, na consulta `IfDataCadastro`).

Os trimestres já baixados ficam em `scripts/banco-central.json`, para o site não perder o dado quando o serviço sai do ar. Uma vez por ano, depois de `npm run atualizar`, rode `node scripts/guardar-banco-central.mjs` e envie o arquivo.

## Comparação entre empresas

Os grupos ficam em `scripts/pares.json`: título da seção, nome dos membros e a lista de empresas, com código CVM e nome curto, na ordem em que aparecem na página. A `nota`, opcional, explica o que muda de uma empresa para outra.

## Desdobramentos e bonificações

A B3 publica o preço do dia, sem ajuste. Para o histórico de uma empresa aparecer, registre os eventos dos últimos 10 anos em `scripts/desdobramentos.json`: `ex` é o primeiro dia de negociação após o evento e `fator`, quantas ações cada ação antiga virou (1,1 em uma bonificação de 10%). Para explicar uma queda que não é desdobramento, como uma cisão, use `fator` 1 e escreva a `nota`.

## Código de negociação errado ou ausente

Algumas empresas preenchem o código errado no cadastro da CVM. A correção fica em `scripts/tickers-corrigidos.json`, pelo código CVM da empresa, e vale mais que o cadastro.
