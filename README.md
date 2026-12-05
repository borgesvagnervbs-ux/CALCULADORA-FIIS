# Simulador de Investimento em FII

Página única (`index.html`), publicada no GitHub Pages. Digite o código do fundo, clique em **Buscar cotação**, informe aportes e tempo, e veja o patrimônio e os dividendos ao final.

## De onde vêm a cotação e o dividendo (sem brapi, sem servidor)

1. **`data/fiis.json`**: o GitHub Actions (`.github/workflows/atualizar-fiis.yml`) roda `scripts/atualizar-fiis.mjs` às 10h, 13h, 16h e 19h (Brasília), de segunda a sexta, e grava a cotação e o último dividendo de cada FII de `scripts/tickers.txt`, usando o Yahoo Finance (com o StatusInvest como reserva). Para incluir um fundo, adicione o código em `scripts/tickers.txt`. Para atualizar na hora: aba Actions → "Atualizar cotações dos FIIs" → Run workflow.
2. **Ao vivo**: para fundos fora da lista (ou se o arquivo estiver com mais de 4 dias), a página consulta o Yahoo Finance por proxies públicos gratuitos (allorigins, codetabs). Eles podem ficar fora do ar.
3. Se nada funcionar, digite a cotação e o dividendo à mão.

## Simulação

Compra só cotas inteiras; o troco fica guardado e entra na compra do mês seguinte. Dividendos são reinvestidos todo mês. Cotação e dividendo ficam constantes no período. Não é recomendação de investimento.
