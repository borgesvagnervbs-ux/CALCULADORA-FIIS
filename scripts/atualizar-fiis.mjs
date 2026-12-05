// Atualiza data/fiis.json com cotação e dividendos dos FIIs listados em scripts/tickers.txt.
// Roda no GitHub Actions (Node 20+). Fonte: Yahoo Finance (com cookie/crumb).
import { readFile, writeFile } from "node:fs/promises";

const tickers = (await readFile(new URL("./tickers.txt", import.meta.url), "utf8"))
  .split(/\s+/).map((t) => t.trim().toUpperCase()).filter((t) => /^[A-Z]{4}\d{2}$/.test(t));

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Yahoo Finance ----------
let yahooSessao = null; // { cookie, crumb }
async function abrirSessaoYahoo() {
  try {
    const r1 = await fetch("https://fc.yahoo.com/", { headers: { "User-Agent": UA }, redirect: "manual" });
    const cookie = (r1.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
    const r2 = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { "User-Agent": UA, Cookie: cookie } });
    const crumb = (await r2.text()).trim();
    if (!r2.ok || !crumb || crumb.includes("<")) throw new Error(`crumb HTTP ${r2.status}`);
    console.log("Sessão Yahoo aberta.");
    return { cookie, crumb };
  } catch (e) {
    console.warn("Sem sessão Yahoo:", e.message);
    return { cookie: "", crumb: "" };
  }
}

async function yahoo(ticker) {
  yahooSessao ??= await abrirSessaoYahoo();
  const { cookie, crumb } = yahooSessao;
  for (const host of ["query2", "query1"]) {
    const url = `https://${host}.finance.yahoo.com/v8/finance/chart/${ticker}.SA?range=1y&interval=1mo&events=div${crumb ? "&crumb=" + encodeURIComponent(crumb) : ""}`;
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", ...(cookie && { Cookie: cookie }) } });
    if (!res.ok) { console.warn(`${ticker} Yahoo ${host}: HTTP ${res.status}`); continue; }
    const r = (await res.json())?.chart?.result?.[0];
    if (!r?.meta?.regularMarketPrice) continue;
    const divs = Object.values(r.events?.dividends || {})
      .map((d) => ({ data: new Date(d.date * 1000).toISOString().slice(0, 10), valor: Number(d.amount) }));
    return montar(r.meta.longName || r.meta.shortName || ticker, r.meta.regularMarketPrice, divs, "Yahoo Finance");
  }
  return null;
}

function montar(nome, cota, divs, fonte) {
  const lista = divs.filter((d) => d.valor > 0).sort((a, b) => a.data.localeCompare(b.data));
  const ultimo = lista.at(-1);
  return {
    nome,
    cota: +Number(cota).toFixed(2),
    dividendo: ultimo ? +ultimo.valor.toFixed(4) : 0,
    dataDividendo: ultimo ? ultimo.data : null,
    media12m: lista.length ? +(lista.reduce((s, d) => s + d.valor, 0) / lista.length).toFixed(4) : 0,
    fonte,
  };
}

async function buscar(ticker) {
  for (const fonte of [yahoo]) {
    try {
      const d = await fonte(ticker);
      if (d?.cota) return d;
    } catch (e) {
      console.warn(`${ticker} ${fonte.name}: ${e.message}`);
    }
  }
  return null;
}

// ---------- Execução ----------
const caminho = new URL("../data/fiis.json", import.meta.url);
let anterior = { fiis: {} };
try { anterior = JSON.parse(await readFile(caminho, "utf8")); } catch {}

const fiis = { ...anterior.fiis };
const porFonte = {};
for (const t of tickers) {
  const d = await buscar(t);
  if (d) { fiis[t] = d; porFonte[d.fonte] = (porFonte[d.fonte] || 0) + 1; }
  await sleep(700);
}
const ok = Object.values(porFonte).reduce((a, b) => a + b, 0);
console.log(`Atualizados ${ok} de ${tickers.length} FIIs.`, porFonte);
if (ok === 0) { console.error("Nenhum FII atualizado; mantendo o arquivo anterior."); process.exit(1); }

const ordenado = Object.fromEntries(Object.keys(fiis).sort().map((k) => [k, fiis[k]]));
await writeFile(caminho, JSON.stringify({ atualizadoEm: new Date().toISOString(), fiis: ordenado }, null, 1) + "\n");
