// Atualiza data/fiis.json com cotação e dividendos dos FIIs listados em scripts/tickers.txt.
// Roda no GitHub Actions (Node 20). Fonte: Yahoo Finance (sem token).
import { readFile, writeFile } from "node:fs/promises";

const tickers = (await readFile(new URL("./tickers.txt", import.meta.url), "utf8"))
  .split(/\s+/).map((t) => t.trim().toUpperCase()).filter((t) => /^[A-Z]{4}\d{2}$/.test(t));

const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function yahoo(ticker) {
  for (const host of ["query1", "query2"]) {
    const url = `https://${host}.finance.yahoo.com/v8/finance/chart/${ticker}.SA?range=1y&interval=1mo&events=div`;
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const r = (await res.json())?.chart?.result?.[0];
      if (!r?.meta?.regularMarketPrice) throw new Error("sem cotação");
      const divs = Object.values(r.events?.dividends || {})
        .map((d) => ({ data: new Date(d.date * 1000).toISOString().slice(0, 10), valor: +Number(d.amount).toFixed(4) }))
        .filter((d) => d.valor > 0)
        .sort((a, b) => a.data.localeCompare(b.data));
      const ultimo = divs.at(-1);
      return {
        nome: r.meta.longName || r.meta.shortName || ticker,
        cota: r.meta.regularMarketPrice,
        dividendo: ultimo ? ultimo.valor : 0,
        dataDividendo: ultimo ? ultimo.data : null,
        media12m: divs.length ? +(divs.reduce((s, d) => s + d.valor, 0) / divs.length).toFixed(4) : 0,
      };
    } catch (e) {
      console.warn(`${ticker} (${host}): ${e.message}`);
    }
  }
  return null;
}

const caminho = new URL("../data/fiis.json", import.meta.url);
let anterior = { fiis: {} };
try { anterior = JSON.parse(await readFile(caminho, "utf8")); } catch {}

const fiis = { ...anterior.fiis };
let ok = 0;
for (const t of tickers) {
  const d = await yahoo(t);
  if (d) { fiis[t] = d; ok++; }
  await sleep(400);
}
console.log(`Atualizados ${ok} de ${tickers.length} FIIs.`);
if (ok === 0) { console.error("Nenhum FII atualizado; mantendo o arquivo anterior."); process.exit(1); }

const ordenado = Object.fromEntries(Object.keys(fiis).sort().map((k) => [k, fiis[k]]));
await writeFile(caminho, JSON.stringify({ atualizadoEm: new Date().toISOString(), fonte: "Yahoo Finance", fiis: ordenado }, null, 1) + "\n");
