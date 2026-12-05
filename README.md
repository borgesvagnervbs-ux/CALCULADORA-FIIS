# Calculadora de FIIs

Digite o código do FII, o valor inicial, o aporte mensal e o tempo. A calculadora busca a cotação e o último dividendo do fundo e mostra o patrimônio e a renda mensal em dividendos ao final do período.

## Como funciona

- `index.html`: a calculadora (página única, sem dependências).
- `functions/`: Cloud Function do Firebase `api` em `GET /api/fii/:ticker`. Busca cotação e dividendos dos últimos 12 meses no Yahoo Finance (sem token) e usa a brapi.dev como reserva para a cotação se `BRAPI_TOKEN` estiver definido. Guarda o resultado por 15 minutos.
- `server.js`: servidor opcional (Render ou local) com a mesma API: `npm install && npm start`.

## Publicar no Firebase

Cloud Functions que acessam a internet exigem o plano **Blaze** (paga conforme o uso; o uso desta calculadora cabe na cota gratuita mensal).

```bash
npm install -g firebase-tools
firebase login
firebase use --add            # escolha seu projeto
cd functions && npm install && cd ..
# opcional: token da brapi como reserva da cotação
echo "BRAPI_TOKEN=seu_token" > functions/.env
firebase deploy
```

O site fica em `https://SEU-PROJETO.web.app` e a API em `/api/fii/MXRF11` no mesmo domínio.

## GitHub Pages

A página também abre no GitHub Pages. Para a busca automática funcionar lá, coloque o endereço da Cloud Function na constante `API_EXTERNA` do `index.html`. Sem isso, dá para digitar a cotação e o dividendo à mão.
