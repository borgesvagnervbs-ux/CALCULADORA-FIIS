// Atualiza data/fiis.json com cotação e dividendos de todos os FIIs negociados
// (lista do Fundamentus, mais scripts/tickers.txt caso ela esteja fora do ar).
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
    const url = `https://${host}.finance.yahoo.com/v8/finance/chart/${ticker}.SA?range=5y&interval=1mo&events=div${crumb ? "&crumb=" + encodeURIComponent(crumb) : ""}`;
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", ...(cookie && { Cookie: cookie }) } });
    if (!res.ok) { if (res.status !== 404) console.warn(`${ticker} Yahoo ${host}: HTTP ${res.status}`); continue; }
    const r = (await res.json())?.chart?.result?.[0];
    if (!r?.meta?.regularMarketPrice) continue;
    const divs = Object.values(r.events?.dividends || {})
      .map((d) => ({ data: new Date(d.date * 1000).toISOString().slice(0, 10), valor: Number(d.amount) }));
    return montar(r.meta.longName || r.meta.shortName || ticker, r.meta.regularMarketPrice, divs, "Yahoo Finance", r.meta.firstTradeDate);
  }
  return null;
}

// Média mensal dos dividendos dos últimos N anos = soma dos pagamentos / meses do período.
// Assim, fundos que pagam a cada 3 ou 6 meses não ficam inflados. Se o fundo tem menos
// histórico que o período, divide pelos meses que existem (historicoMeses avisa na tela).
// Pagamentos acima de 8% da cota num único evento são tratados como amortização e ignorados.
function media(lista, anos, historicoMeses) {
  const corte = new Date();
  corte.setFullYear(corte.getFullYear() - anos);
  const janela = lista.filter((d) => d.data > corte.toISOString().slice(0, 10));
  if (!janela.length) return 0;
  const meses = Math.max(1, Math.min(anos * 12, historicoMeses ?? anos * 12));
  return +(janela.reduce((s, d) => s + d.valor, 0) / meses).toFixed(4);
}

function montar(nome, cota, divs, fonte, primeiroPregao) {
  const lista = divs
    .filter((d) => d.valor > 0 && d.valor <= 0.08 * cota)
    .sort((a, b) => a.data.localeCompare(b.data));
  const ultimo = lista.at(-1);
  const inicio = primeiroPregao ? new Date(primeiroPregao * 1000) : lista[0] ? new Date(lista[0].data) : null;
  const historicoMeses = inicio ? Math.max(1, Math.round((Date.now() - inicio) / (30.44 * 86400000))) : null;
  return {
    nome,
    cota: +Number(cota).toFixed(2),
    dividendo: ultimo ? +ultimo.valor.toFixed(4) : 0,
    dataDividendo: ultimo ? ultimo.data : null,
    media12m: media(lista, 1, historicoMeses),
    media3a: media(lista, 3, historicoMeses),
    media5a: media(lista, 5, historicoMeses),
    historicoMeses,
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

// ---------- Lista de FIIs negociados (Fundamentus) ----------
// Só os códigos importam: o nome vem do Yahoo.
async function listaFIIs() {
  const res = await fetch("https://www.fundamentus.com.br/fii_resultado.php", { headers: { "User-Agent": UA, Accept: "text/html" } });
  if (!res.ok) throw new Error(`Fundamentus HTTP ${res.status}`);
  const html = await res.text();
  return [...new Set([...html.matchAll(/detalhes\.php\?papel=([A-Z]{4}11)/g)].map((m) => m[1]))];
}

// ---------- Execução ----------
let listados = [];
try {
  listados = await listaFIIs();
  console.log(`Fundamentus: ${listados.length} FIIs listados.`);
} catch (e) {
  console.warn("Lista de FIIs indisponível; usando só scripts/tickers.txt:", e.message);
}
const todos = [...new Set([...tickers, ...listados])].sort();
const caminho = new URL("../data/fiis.json", import.meta.url);
let anterior = { fiis: {} };
try { anterior = JSON.parse(await readFile(caminho, "utf8")); } catch {}

const fiis = { ...anterior.fiis };
const porFonte = {};
for (const t of todos) {
  const d = await buscar(t);
  if (d) {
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

// Diagnóstico: fundos com DY anual (média 1 ano) acima de 25%, que podem ter dados distorcidos
const altos = Object.entries(ordenado)
  .map(([t, d]) => [t, d.cota ? (d.media12m * 12) / d.cota : 0, d])
  .filter(([, dy]) => dy > 0.25)
  .sort((a, b) => b[1] - a[1]);
console.log(`DY 1 ano acima de 25%: ${altos.length} fundos`);
for (const [t, dy, d] of altos.slice(0, 40)) console.log(`  ${t} DY ${(dy * 100).toFixed(0)}% cota ${d.cota} ult ${d.dividendo} m1 ${d.media12m} m3 ${d.media3a} m5 ${d.media5a}`);
