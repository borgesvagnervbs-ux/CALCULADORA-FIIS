// Atualiza data/fiis.json com cotação e dividendos de todos os FIIs listados na B3\n// (mais os de scripts/tickers.txt, caso a lista da B3 esteja fora do ar).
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
    if (!res.ok) { if (res.status !== 404) console.warn(`${ticker} Yahoo ${host}: HTTP ${res.status}`); continue; }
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

// ---------- Lista de FIIs negociados ----------
// Só os códigos importam: o nome vem do Yahoo.
async function listaB3() {
  const nomes = {};
  // Fundamentus: tabela com todos os FIIs negociados
  try {
    const res = await fetch("https://www.fundamentus.com.br/fii_resultado.php", { headers: { "User-Agent": UA, Accept: "text/html" } });
    const html = await res.text();
    console.log(`Fundamentus HTTP ${res.status}, ${html.length} bytes`);
    for (const m of html.matchAll(/detalhes\.php\?papel=([A-Z]{4}11)/g)) nomes[m[1]] = nomes[m[1]] || "";
  } catch (e) { console.warn("Fundamentus:", e.message); }
  // B3 (sondagem)
  for (const [ep, body] of [["GetListedFundsSIG", { typeFund: 7, pageNumber: 1, pageSize: 120 }], ["GetListedFunds", { typeFund: 7, pageNumber: 1, pageSize: 120 }], ["GetListedFundsSIG", { language: "pt-br", typeFund: 1, pageNumber: 1, pageSize: 120 }]]) {
    try {
      const q = Buffer.from(JSON.stringify(body)).toString("base64");
      const res = await fetch(`https://sistemaswebb3-listados.b3.com.br/fundsProxy/fundsCall/${ep}/${q}`, { headers: { "User-Agent": UA, Accept: "application/json" } });
      const t = await res.text();
      console.log(`B3 ${ep} ${JSON.stringify(body)}: HTTP ${res.status} ${t.slice(0, 250)}`);
    } catch (e) { console.warn("B3:", e.message); }
  }
  return nomes;
}

// ---------- Execução ----------
let nomesB3 = {};
try {
  nomesB3 = await listaB3();
  console.log(`B3: ${Object.keys(nomesB3).length} FIIs listados.`);
} catch (e) {
  console.warn("Lista da B3 indisponível:", e.message);
}
const todos = [...new Set([...tickers, ...Object.keys(nomesB3)])].sort();
const caminho = new URL("../data/fiis.json", import.meta.url);
let anterior = { fiis: {} };
try { anterior = JSON.parse(await readFile(caminho, "utf8")); } catch {}

const fiis = { ...anterior.fiis };
const porFonte = {};
for (const t of todos) {
  const d = await buscar(t);
  if (d) {
    if (nomesB3[t]) d.nomeB3 = nomesB3[t];
    fiis[t] = d;
    porFonte[d.fonte] = (porFonte[d.fonte] || 0) + 1;
  }
  await sleep(400);
}
const ok = Object.values(porFonte).reduce((a, b) => a + b, 0);
console.log(`Atualizados ${ok} de ${todos.length} FIIs.`, porFonte);
if (ok === 0) { console.error("Nenhum FII atualizado; mantendo o arquivo anterior."); process.exit(1); }

const ordenado = Object.fromEntries(Object.keys(fiis).sort().map((k) => [k, fiis[k]]));
await writeFile(caminho, JSON.stringify({ atualizadoEm: new Date().toISOString(), fiis: ordenado }, null, 1) + "\n");
