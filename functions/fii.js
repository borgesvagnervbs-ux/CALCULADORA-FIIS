// Busca cotação e dividendos de um FII.
// Usado pela Cloud Function do Firebase (functions/index.js) e pelo server.js (Render/local).
// Fonte principal: Yahoo Finance (cotação + histórico de dividendos, sem token).
// Fonte reserva para a cotação: brapi.dev (precisa de token em BRAPI_TOKEN).

const CACHE_MS = 15 * 60 * 1000; // 15 minutos
const cache = new Map();

const UA = "Mozilla/5.0 (compatible; CalculadoraFIIs/2.0)";

export function normalizarTicker(raw) {
  const t = String(raw || "").trim().toUpperCase().replace(/\.SA$/, "");
  if (!/^[A-Z]{4}\d{1,2}[A-Z]?$/.test(t)) {
    const err = new Error("Código inválido. Use o formato MXRF11.");
    err.status = 400;
    throw err;
  }
  return t;
}

async function getJson(url, headers = {}, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", ...headers }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} em ${new URL(url).host}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function buscarYahoo(ticker) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}.SA?range=1y&interval=1mo&events=div`;
  const data = await getJson(url);
  const r = data?.chart?.result?.[0];
  if (!r) throw new Error(data?.chart?.error?.description || "Ticker não encontrado no Yahoo");

  const meta = r.meta || {};
  const dividendos = Object.values(r.events?.dividends || {})
    .map((d) => ({ data: new Date(d.date * 1000).toISOString().slice(0, 10), valor: Number(d.amount) }))
    .filter((d) => d.valor > 0)
    .sort((a, b) => a.data.localeCompare(b.data));

  return {
    nome: meta.longName || meta.shortName || ticker,
    valorCota: Number(meta.regularMarketPrice) || 0,
    dividendos,
  };
}

export async function buscarCotaBrapi(ticker, token) {
  if (!token) return null;
  const data = await getJson(`https://brapi.dev/api/quote/${ticker}`, { Authorization: `Bearer ${token}` });
  const q = data?.results?.[0];
  if (!q) return null;
  return { nome: q.longName || q.shortName || ticker, valorCota: Number(q.regularMarketPrice) || 0 };
}

export async function buscarFII(rawTicker, { brapiToken } = {}) {
  const ticker = normalizarTicker(rawTicker);
  const hit = cache.get(ticker);
  if (hit && Date.now() - hit.t < CACHE_MS) return hit.v;

  let yahoo = null;
  try {
    yahoo = await buscarYahoo(ticker);
  } catch (e) {
    console.warn(`Yahoo falhou para ${ticker}:`, e.message);
  }

  let nome = yahoo?.nome || ticker;
  let valorCota = yahoo?.valorCota || 0;
  let fonteCota = valorCota ? "Yahoo Finance" : null;

  if (!valorCota) {
    try {
      const b = await buscarCotaBrapi(ticker, brapiToken);
      if (b?.valorCota) {
        valorCota = b.valorCota;
        nome = b.nome;
        fonteCota = "brapi.dev";
      }
    } catch (e) {
      console.warn(`brapi falhou para ${ticker}:`, e.message);
    }
  }

  if (!valorCota) {
    const err = new Error(`Não encontrei a cotação de ${ticker}.`);
    err.status = 404;
    throw err;
  }

  const dividendos12m = yahoo?.dividendos || [];
  const ultimo = dividendos12m[dividendos12m.length - 1] || null;
  const soma12m = dividendos12m.reduce((s, d) => s + d.valor, 0);

  const v = {
    ok: true,
    ticker,
    nome,
    valorCota,
    ultimoDividendo: ultimo ? ultimo.valor : 0,
    dataUltimoDividendo: ultimo ? ultimo.data : null,
    mediaDividendos12m: dividendos12m.length ? soma12m / dividendos12m.length : 0,
    somaDividendos12m: soma12m,
    dividendos12m,
    fonteCota,
    fonteDividendo: dividendos12m.length ? "Yahoo Finance" : null,
    atualizadoEm: new Date().toISOString(),
  };
  cache.set(ticker, { t: Date.now(), v });
  return v;
}
