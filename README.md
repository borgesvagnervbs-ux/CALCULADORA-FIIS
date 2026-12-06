# Simulador de Investimento em FII

Página única (`index.html`), publicada no GitHub Pages. Digite o código do fundo, informe aportes e tempo, e veja o patrimônio e os dividendos ao final.

## De onde vêm a cotação e o dividendo (sem brapi, sem servidor)

1. **`data/fiis.json`**: o GitHub Actions (`.github/workflows/atualizar-fiis.yml`) roda `scripts/atualizar-fiis.mjs` às 10h, 13h, 16h e 19h (Brasília), de segunda a sexta, e grava a cotação e o último dividendo de todos os FIIs negociados (lista do Fundamentus; `scripts/tickers.txt` é a reserva se ela falhar), usando o Yahoo Finance. Para atualizar na hora: aba Actions → "Atualizar cotações dos FIIs" → Run workflow.
2. **Ao vivo**: para fundos fora da lista (ou se o arquivo estiver com mais de 4 dias), a página consulta o Yahoo Finance por proxies públicos gratuitos (allorigins, codetabs). Eles podem ficar fora do ar.
3. Se nada funcionar, digite a cotação e o dividendo à mão.

## Sugestões ao digitar

Ao digitar parte do código ou do nome, a página mostra os FIIs de `data/fiis.json` que combinam (sem banco de dados). Setas + Enter ou clique para escolher.

## Simulação

Mês 1: só o aporte inicial. A partir do mês 2: recebe os dividendos das cotas do mês anterior e faz o aporte mensal, reinvestindo tudo. Compra só cotas inteiras; o troco fica guardado para o mês seguinte. Cotação e dividendo ficam constantes no período. O dividendo pode ser a média de 1 ano (padrão), 3 anos ou 5 anos (média por pagamento no período; fundos mais novos usam o histórico que têm) ou o último pago; a tela mostra o DY anual estimado. Não é recomendação de investimento.
